import React, { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, updateDoc, doc, serverTimestamp, increment, deleteDoc } from 'firebase/firestore';
import { Plus, Search, ShoppingBag, CheckCircle2, Clock, XCircle, ChevronRight, User, ShoppingCart, Trash2, X, Package, AlertCircle, Copy, Check, Calendar } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatCurrency, cn } from '../lib/utils';
import { format } from 'date-fns';
import { IPHONE_MODELS } from '../constants';

interface Product {
  id: string;
  name: string;
  originalPrice: number;
  costPrice: number;
  discountPrice: number;
  stock: number;
  modelsStock?: { [color: string]: { [model: string]: number } };
  imageUrl: string;
  category: string;
}

interface OrderItem {
  productId: string;
  name: string;
  color?: string;
  model?: string;
  quantity: number;
  priceAtOrder: number;
  costAtOrder: number;
}

interface Order {
  id: string;
  orderId: string;
  customerName: string;
  phone?: string;
  address?: string;
  items: OrderItem[];
  totalAmount: number;
  status: 'pending' | 'completed' | 'cancelled';
  notes?: string;
  createdAt: any;
}

export function Orders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  
  // New Order State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [modelPickerProduct, setModelPickerProduct] = useState<Product | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (orderId: string) => {
    const idToCopy = orderId.replace('ORD-', '');
    navigator.clipboard.writeText(idToCopy);
    setCopiedId(orderId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  useEffect(() => {
    // Orders listener
    const qOrders = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const unsubscribeOrders = onSnapshot(qOrders, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(docs);
      setLoading(false);
      setError(null);
    }, (error) => {
      console.error("Orders listener error:", error);
      setError("Failed to load orders. Check your connection.");
    });

    // Products real-time sync for cart validation and stock display
    const qProducts = query(collection(db, 'products'));
    const unsubscribeProducts = onSnapshot(qProducts, (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
      setError(null);
    }, (error) => {
      console.error("Products listener error:", error);
      setError("Failed to load catalog. Check your connection.");
    });

    return () => {
      unsubscribeOrders();
      unsubscribeProducts();
    };
  }, []);

  const handleCreateOrder = async (e: React.FormEvent | React.MouseEvent, status: Order['status'] = 'pending') => {
    e.preventDefault();
    if (!customerName || !customerPhone || customerPhone.length > 11 || !customerAddress || cart.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    const totalAmount = cart.reduce((sum, item) => sum + (item.priceAtOrder * item.quantity), 0);
    const orderId = `ORD-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;

    try {
      // 1. Create order
      const orderData = {
        orderId,
        customerName,
        phone: customerPhone,
        address: customerAddress,
        notes: orderNotes,
        items: cart,
        totalAmount,
        status: status,
        createdAt: serverTimestamp()
      };

      try {
        await addDoc(collection(db, 'orders'), orderData);
      } catch (err: any) {
        console.error("Order creation failed", err);
        handleFirestoreError(err, OperationType.CREATE, 'orders');
        throw err;
      }

      // 2. Update stock for each item using atomic increment
      for (const item of cart) {
        try {
          const productRef = doc(db, 'products', item.productId);
          const product = products.find(p => p.id === item.productId);
          if (!product) continue;
          
          if (item.model && item.color) {
            await updateDoc(productRef, {
              stock: increment(-item.quantity),
              [`modelsStock.${item.color}.${item.model}`]: increment(-item.quantity),
              updatedAt: serverTimestamp()
            });
          } else {
            await updateDoc(productRef, {
              stock: increment(-item.quantity),
              updatedAt: serverTimestamp()
            });
          }
        } catch (err: any) {
          console.error(`Stock update failed for product ${item.productId}`, err);
          handleFirestoreError(err, OperationType.UPDATE, `products/${item.productId}`);
        }
      }

      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setOrderNotes('');
      setShowAddForm(false);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to complete order. Please check permissions.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateOrderStatus = async (order: Order, status: Order['status']) => {
    try {
      // If cancelling an order that was either pending or completed, we must restore the stock
      if (status === 'cancelled' && (order.status === 'pending' || order.status === 'completed')) {
        for (const item of order.items) {
          try {
            const productRef = doc(db, 'products', item.productId);
            if (item.model && item.color) {
              await updateDoc(productRef, {
                stock: increment(item.quantity),
                [`modelsStock.${item.color}.${item.model}`]: increment(item.quantity),
                updatedAt: serverTimestamp()
              });
            } else {
              await updateDoc(productRef, {
                stock: increment(item.quantity),
                updatedAt: serverTimestamp()
              });
            }
          } catch (err: any) {
            console.error(`Failed to restore stock for product ${item.productId}`, err);
          }
        }
      }

      await updateDoc(doc(db, 'orders', order.id), { status });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleDeleteOrder = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'orders', id));
      setDeletingOrderId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `orders/${id}`);
    }
  };

  const addToCart = (product: Product, color?: string, model?: string) => {
    if (product.category === 'Ph Cover' && (!color || !model)) {
      setModelPickerProduct(product);
      if (color) setSelectedColor(color);
      return;
    }

    const availableStock = (color && model && product.modelsStock) ? (product.modelsStock[color]?.[model] || 0) : product.stock;
    const existing = cart.find(item => item.productId === product.id && item.color === color && item.model === model);
    
    if (existing) {
      if (existing.quantity >= availableStock) {
        setError(`Cannot add more than ${availableStock} units of ${product.name}${color ? ` (${color})` : ''}${model ? ` (${model})` : ''}`);
        return;
      }
      setCart(cart.map(item => 
        (item.productId === product.id && item.color === color && item.model === model)
          ? { ...item, quantity: item.quantity + 1 } 
          : item
      ));
    } else {
      if (availableStock <= 0) {
        setError(`${product.name}${color ? ` (${color})` : ''}${model ? ` (${model})` : ''} is out of stock`);
        return;
      }
      setCart([...cart, { 
        productId: product.id, 
        name: product.name,
        color: color,
        model: model,
        quantity: 1, 
        priceAtOrder: product.discountPrice,
        costAtOrder: (product as any).costPrice || 0
      }]);
    }
    setModelPickerProduct(null);
    setSelectedColor(null);
    setError(null);
  };

  const updateCartItemQuantity = (productId: string, delta: number, color?: string, model?: string) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    setCart(cart.map(item => {
      if (item.productId === productId && item.color === color && item.model === model) {
        const newQuantity = Math.max(0, item.quantity + delta);
        const availableStock = (color && model && product.modelsStock) ? (product.modelsStock[color]?.[model] || 0) : product.stock;

        if (newQuantity > availableStock) {
          setError(`Only ${availableStock} units available for ${product.name}${color ? ` (${color})` : ''}${model ? ` (${model})` : ''}`);
          return item;
        }
        return { ...item, quantity: newQuantity };
      }
      return item;
    }).filter(item => item.quantity > 0));
    setError(null);
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter(item => item.productId !== productId));
  };

  const filteredOrders = orders.filter(o => {
    const matchesSearch = o.orderId.toLowerCase().includes(search.toLowerCase()) ||
                         o.customerName.toLowerCase().includes(search.toLowerCase());
    const matchesDate = !filterDate || (o.createdAt?.toDate && format(o.createdAt.toDate(), 'yyyy-MM-dd') === filterDate);
    return matchesSearch && matchesDate;
  });

  const getStatusIcon = (status: Order['status']) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="text-green-500" size={18} />;
      case 'cancelled': return <XCircle className="text-red-500" size={18} />;
      default: return <Clock className="text-amber-500" size={18} />;
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Orders</h1>
            <p className="text-xs text-slate-500">Track and manage customer purchases.</p>
          </div>
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center justify-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-slate-200 active:scale-95 transition-all"
          >
            <Plus size={18} />
            New Order
          </button>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative group flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-slate-900 transition-colors" size={18} />
            <input
              type="text"
              placeholder="Search orders..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all text-sm"
            />
          </div>
          <div className="relative group min-w-[180px]">
             <Calendar className={cn(
               "absolute left-4 top-1/2 -translate-y-1/2 transition-colors",
               filterDate ? "text-slate-900" : "text-slate-400"
             )} size={18} />
             <input 
               type="date"
               value={filterDate}
               onChange={(e) => setFilterDate(e.target.value)}
               className={cn(
                 "w-full bg-white border border-slate-200 rounded-xl py-3 pl-11 pr-10 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all text-sm font-medium appearance-none",
                 filterDate ? "text-slate-900 border-slate-400" : "text-slate-500"
               )}
             />
             {filterDate && (
               <button 
                 onClick={() => setFilterDate('')}
                 className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
               >
                 <X size={14} />
               </button>
             )}
          </div>
        </div>
      </div>

      {/* New Order Modal */}
      <AnimatePresence>
        {showAddForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">Create New Order</h2>
                <button onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-slate-900">
                  <X size={24} />
                </button>
              </div>
              
              <div className="flex-1 overflow-hidden flex flex-col md:flex-row bg-slate-50">
                {/* Product Selection */}
                <div className="flex-1 p-4 md:p-6 overflow-y-auto bg-white flex flex-col gap-4 min-h-0">
                  {error && (
                    <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3 text-red-600 text-xs shadow-sm">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <p>{error}</p>
                    </div>
                  )}
                  
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Catalog</h3>
                    <div className="flex gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
                      {['All', 'Ph Cover', 'Keychains'].map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={cn(
                            "px-2.5 py-1 text-[9px] font-bold rounded-md transition-all uppercase tracking-tight whitespace-nowrap",
                            selectedCategory === cat 
                              ? "bg-white text-slate-900 shadow-sm" 
                              : "text-slate-500 hover:text-slate-700"
                          )}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 pb-6">
                    {loading ? (
                      <div className="col-span-full py-10 text-center text-slate-400 text-xs italic animate-pulse">Syncing catalog...</div>
                    ) : products.filter(p => selectedCategory === 'All' || p.category === selectedCategory).length === 0 ? (
                      <div className="col-span-full py-10 text-center flex flex-col items-center gap-3 border border-dashed border-slate-200 rounded-2xl bg-slate-50">
                        <Package size={24} className="text-slate-300" />
                        <p className="text-slate-400 font-bold text-[10px] uppercase tracking-widest">No products in this category</p>
                      </div>
                    ) : products
                      .filter(p => selectedCategory === 'All' || p.category === selectedCategory)
                      .map(product => (
                      <button
                        key={product.id}
                        type="button"
                        disabled={product.stock <= 0}
                        onClick={() => addToCart(product)}
                        className={cn(
                          "p-2.5 sm:p-4 rounded-2xl sm:rounded-3xl border text-left transition-all active:scale-95 flex flex-col gap-2 sm:gap-3 group relative overflow-hidden",
                          product.stock > 0
                            ? "border-slate-200 bg-white hover:border-slate-900 shadow-sm" 
                            : "border-slate-100 bg-slate-50 opacity-50 cursor-not-allowed"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 overflow-hidden border border-slate-100 transition-transform group-hover:scale-110">
                            {product.imageUrl ? (
                              <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package size={14} className="sm:w-[18px] sm:h-[18px]" />
                            )}
                          </div>
                          <div className={cn(
                            "text-[8px] sm:text-[10px] px-1 sm:px-1.5 py-0.5 rounded-md font-bold uppercase tracking-tight",
                            product.stock > 5 ? "bg-green-50 text-green-600" : product.stock > 0 ? "bg-amber-50 text-amber-600" : "bg-red-50 text-red-600"
                          )}>
                             {product.stock > 0 ? `${product.stock} left` : 'Out'}
                          </div>
                        </div>
                        
                        <div className="space-y-0.5">
                          <div className="text-[10px] sm:text-xs font-bold text-slate-900 truncate">{product.name}</div>
                          <div className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-tight">{formatCurrency(product.discountPrice || 0)}</div>
                        </div>

                        {cart.find(i => i.productId === product.id) && (
                          <div className="absolute top-2 right-2 bg-slate-900 text-white text-[8px] font-bold px-2 py-1 rounded-full shadow-lg border border-white/20">
                            {cart.find(i => i.productId === product.id)?.quantity}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cart Summary */}
                <div className="w-full md:w-96 bg-slate-50 flex flex-col border-t md:border-t-0 md:border-l border-slate-200 h-[40vh] md:h-auto shrink-0">
                  <div className="flex-1 overflow-y-auto p-4 md:p-6 min-h-0">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Order Details</h3>
                        <div className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded-md flex items-center gap-1.5">
                          <Clock size={10} />
                          {format(new Date(), 'MMM d, y h:mm a')}
                        </div>
                      </div>
                      
                      <div className="space-y-3 mb-8">
                      <input 
                        required 
                        placeholder="Customer Name"
                        value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                        className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900/5 focus:outline-none text-sm"
                      />
                      <input 
                        required
                        type="tel"
                        placeholder="Phone Number (Max 11 digits)"
                        value={customerPhone}
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '');
                          if (val.length <= 11) {
                            setCustomerPhone(val);
                          }
                        }}
                        className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900/5 focus:outline-none text-sm"
                      />
                      <textarea 
                        required
                        placeholder="Delivery Address"
                        value={customerAddress}
                        onChange={e => setCustomerAddress(e.target.value)}
                        rows={2}
                        className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900/5 focus:outline-none text-sm resize-none"
                      />
                      <textarea 
                        placeholder="Order Notes (Optional)"
                        value={orderNotes}
                        onChange={e => setOrderNotes(e.target.value)}
                        rows={2}
                        className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900/5 focus:outline-none text-sm resize-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Cart Items</label>
                        {cart.length > 0 && <span className="text-[10px] font-bold text-slate-900 px-2 py-0.5 bg-slate-200 rounded-full">{cart.length}</span>}
                      </div>
                      <div className="space-y-2 min-h-[100px]">
                        {cart.map(item => (
                          <div key={`${item.productId}-${item.color}-${item.model}`} className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                              {(item.color || item.model) && (
                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">
                                  {item.color}{item.color && item.model ? ' / ' : ''}{item.model}
                                </div>
                              )}
                              <div className="text-[10px] text-slate-500 mt-0.5">{formatCurrency(item.priceAtOrder)}</div>
                            </div>
                            <div className="flex items-center gap-1 bg-slate-50 rounded-lg p-0.5 border border-slate-100">
                              <button 
                                onClick={() => updateCartItemQuantity(item.productId, -1, item.color, item.model)}
                                className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-white text-slate-500 transition-colors"
                              >
                                <Trash2 size={12} className={cn(item.quantity === 1 ? "text-red-500" : "text-slate-400")} />
                              </button>
                              <span className="text-xs font-bold text-slate-900 w-6 text-center">{item.quantity}</span>
                              <button 
                                onClick={() => updateCartItemQuantity(item.productId, 1, item.color, item.model)}
                                className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-white text-slate-500 transition-colors"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                        {cart.length === 0 && (
                          <div className="text-center py-6 text-slate-400 text-[10px] font-bold uppercase tracking-widest border border-dashed border-slate-200 rounded-xl flex flex-col items-center gap-2">
                            <ShoppingCart size={16} />
                            Empty
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 md:p-6 border-t border-slate-200 bg-white sticky bottom-0">
                    <div className="flex justify-between items-center font-bold text-slate-900 text-lg mb-4">
                      <span className="text-sm font-medium text-slate-500">Total Amount</span>
                      <span>{formatCurrency(cart.reduce((sum, item) => sum + (item.priceAtOrder * item.quantity), 0))}</span>
                    </div>
                    <div className="space-y-2">
                      <button
                        disabled={cart.length === 0 || !customerName || !customerPhone || customerPhone.length > 11 || !customerAddress || isSubmitting}
                        onClick={(e) => handleCreateOrder(e, 'completed')}
                        className="w-full bg-green-500 text-white py-4 rounded-xl font-bold hover:bg-green-600 disabled:bg-slate-200 disabled:cursor-not-allowed transition-all shadow-xl shadow-green-100 flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 size={18} />
                        {isSubmitting ? 'Processing...' : 'Complete Order'}
                      </button>
                      <button
                        disabled={cart.length === 0 || !customerName || !customerPhone || customerPhone.length > 11 || !customerAddress || isSubmitting}
                        onClick={(e) => handleCreateOrder(e, 'pending')}
                        className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold hover:bg-slate-800 disabled:bg-slate-200 disabled:cursor-not-allowed transition-all text-[11px] uppercase tracking-widest"
                      >
                        {isSubmitting ? '...' : 'Save as Pending'}
                      </button>
                      {((!customerName || !customerPhone || customerPhone.length > 11 || !customerAddress) && cart.length > 0) && (
                        <p className="text-[10px] text-red-500 text-center font-medium">
                          {customerPhone && customerPhone.length > 11 
                            ? "Phone number cannot exceed 11 digits" 
                            : "Name, Phone (Max 11), and Address required"}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Model Picker Modal */}
      <AnimatePresence>
        {modelPickerProduct && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
                    {modelPickerProduct.imageUrl ? (
                      <img src={modelPickerProduct.imageUrl} className="w-full h-full object-cover" />
                    ) : (
                      <Package size={24} className="text-slate-300" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{modelPickerProduct.name}</h2>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-widest">
                      {selectedColor ? `Standard for ${selectedColor}` : 'Select Color'}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => {
                    setModelPickerProduct(null);
                    setSelectedColor(null);
                  }} 
                  className="text-slate-400 hover:text-slate-900"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {!selectedColor ? (
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Available Colors</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                       {Object.keys(modelPickerProduct.modelsStock || {}).map(color => (
                         <button
                           key={color}
                           onClick={() => setSelectedColor(color)}
                           className="p-3 bg-white border border-slate-200 rounded-xl font-bold text-xs hover:border-slate-900 transition-all text-center"
                         >
                           {color}
                         </button>
                       ))}
                       {Object.keys(modelPickerProduct.modelsStock || {}).length === 0 && (
                         <div className="col-span-full text-center py-10 text-slate-400 italic text-sm">No colors defined for this product.</div>
                       )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setSelectedColor(null)} className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-slate-900 flex items-center gap-1">
                        <ChevronRight size={12} className="rotate-180" /> Back to Colors
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {IPHONE_MODELS.map(model => {
                        const stock = modelPickerProduct.modelsStock?.[selectedColor]?.[model] || 0;
                        const isInCart = cart.some(item => item.productId === modelPickerProduct.id && item.color === selectedColor && item.model === model);
                        
                        return (
                          <button
                            key={model}
                            disabled={stock === 0}
                            onClick={() => addToCart(modelPickerProduct, selectedColor, model)}
                            className={cn(
                              "p-3 rounded-2xl border text-left transition-all active:scale-95 flex flex-col gap-1",
                              stock !== 0 
                                ? "border-slate-200 hover:border-slate-900 bg-white hover:shadow-md" 
                                : "border-slate-100 bg-slate-50 opacity-50 cursor-not-allowed"
                            )}
                          >
                            <span className="text-[10px] font-bold text-slate-900 leading-tight">{model}</span>
                            <div className="flex items-center justify-between mt-auto">
                              <span className={cn(
                                "text-[9px] font-black uppercase tracking-tighter",
                                stock > 5 ? "text-green-600" : stock > 0 ? "text-amber-600" : "text-red-500"
                              )}>
                                {stock > 0 ? `${stock} left` : 'Out'}
                              </span>
                              {isInCart && <div className="w-1.5 h-1.5 bg-slate-900 rounded-full" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100 text-center">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Only displaying models with stock management enabled</p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingOrderId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center"
            >
              <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Delete Order?</h3>
              <p className="text-slate-500 mb-8 text-sm">Action cannot be undone. Order history will be removed.</p>
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => setDeletingOrderId(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => handleDeleteOrder(deletingOrderId)}
                  className="px-4 py-2 bg-red-500 text-white rounded-xl font-medium hover:bg-red-600 transition-colors shadow-lg shadow-red-100"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Orders List */}
      <div className="space-y-10">
        {loading ? (
          <div className="text-center py-20 text-slate-400">Loading orders...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-200 py-20 text-center flex flex-col items-center">
             <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-200 mb-4">
               <ShoppingBag size={32} />
             </div>
             <p className="text-slate-500 font-medium tracking-tight">No orders found.</p>
          </div>
        ) : (
          (() => {
            const groups = filteredOrders.reduce((acc: { [key: string]: Order[] }, order) => {
              const dateKey = order.createdAt?.toDate 
                ? format(order.createdAt.toDate(), 'eeee, MMMM do') 
                : format(new Date(), 'eeee, MMMM do');
              if (!acc[dateKey]) acc[dateKey] = [];
              acc[dateKey].push(order);
              return acc;
            }, {});

            return (Object.entries(groups) as [string, Order[]][]).map(([date, dateOrders]) => (
              <div key={date} className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-px flex-1 bg-slate-100" />
                  <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] whitespace-nowrap bg-slate-50/50 px-3 py-1 rounded-full border border-slate-100">
                    {date}
                  </h2>
                  <div className="h-px flex-1 bg-slate-100" />
                </div>

              <div className="grid grid-cols-2 md:grid-cols-1 gap-2.5 md:gap-4">
                {(dateOrders as Order[]).map(order => (
                  <motion.div 
                    layout
                    key={order.id}
                    className="bg-white rounded-xl md:rounded-2xl border border-slate-200 p-2.5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-6 hover:shadow-lg hover:shadow-slate-100 transition-all border-l-4 relative group"
                    style={{ borderLeftColor: order.status === 'completed' ? '#22c55e' : order.status === 'cancelled' ? '#ef4444' : '#f59e0b' }}
                  >
                    <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6 flex-1 min-w-0">
                      <div className="space-y-1 md:space-y-2 w-full">
                        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-[9px] md:text-xs font-bold text-slate-400">#{order.orderId}</span>
                            <button 
                              onClick={() => copyToClipboard(order.orderId)}
                              className="p-0.5 md:p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 transition-colors"
                              title="Copy ID"
                            >
                              {copiedId === order.orderId ? <Check size={8} className="text-green-500" /> : <Copy size={8} />}
                            </button>
                          </div>
                          <div className={cn(
                            "px-1.5 py-0.5 rounded-full text-[7px] md:text-[10px] font-bold uppercase tracking-wider",
                            order.status === 'completed' ? "bg-green-50 text-green-700" : 
                            order.status === 'cancelled' ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"
                          )}>
                            {order.status}
                          </div>
                        </div>
                        
                        <div className="space-y-0.5">
                          <h3 className="text-xs md:text-lg font-bold text-slate-900 leading-tight truncate md:whitespace-normal">{order.customerName}</h3>
                          <div className="flex items-center gap-1 text-[8px] md:text-xs text-slate-400">
                            <Clock size={10} />
                            {order.createdAt?.toDate ? format(order.createdAt.toDate(), 'h:mm a') : '...'}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1 md:gap-2 max-h-[44px] md:max-h-none overflow-hidden">
                          {order.items.map((item, i) => (
                            <div key={i} className="bg-slate-50 border border-slate-100 rounded md:rounded-lg px-1 md:px-2 py-0.5 md:py-1">
                              <span className="text-[8px] md:text-[10px] font-bold text-slate-700 truncate block max-w-[60px] md:max-w-none">{item.name} x{item.quantity}</span>
                            </div>
                          ))}
                        </div>

                        <div className="hidden md:flex flex-col gap-1">
                          {order.phone && <div className="text-xs text-slate-500 flex items-center gap-1"><User size={12} /> {order.phone}</div>}
                          {order.address && <div className="text-xs text-slate-400 italic line-clamp-1">{order.address}</div>}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 md:gap-4 md:min-w-[150px] pt-2 md:pt-0 border-t md:border-t-0 border-slate-50">
                      <div className="text-sm md:text-xl font-black text-slate-900">{formatCurrency(order.totalAmount)}</div>
                      <div className="flex items-center gap-1.5">
                        {order.status === 'pending' ? (
                          <>
                            <button 
                              onClick={() => updateOrderStatus(order, 'completed')} 
                              className="bg-green-500 text-white px-2 py-1.5 md:px-4 md:py-2 rounded-lg md:rounded-xl hover:bg-green-600 transition-all flex items-center gap-1.5 text-[9px] md:text-xs font-bold shadow-sm"
                            >
                              <CheckCircle2 size={12} className="md:w-4 md:h-4" />
                              <span className="hidden md:inline">Complete</span>
                              <span className="md:hidden">Done</span>
                            </button>
                            <button 
                              onClick={() => updateOrderStatus(order, 'cancelled')} 
                              className="bg-slate-100 text-slate-500 p-1.5 md:p-2 rounded-lg md:rounded-xl hover:bg-slate-200"
                            >
                              <XCircle size={14} className="md:w-4 md:h-4" />
                            </button>
                          </>
                        ) : (
                          <button 
                            onClick={() => setDeletingOrderId(order.id)} 
                            className="p-1.5 md:p-2 text-slate-300 hover:text-red-500 transition-all"
                          >
                            <Trash2 size={16} className="md:w-5 md:h-5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {order.notes && (
                      <div className="mt-1 md:mt-0 md:absolute md:top-0 md:right-1/2 md:translate-x-1/2 md:-mt-2 bg-amber-50 text-amber-700 px-2 py-0.5 md:px-3 md:py-1 rounded md:rounded-full text-[8px] md:text-[10px] font-bold border border-amber-100 shadow-sm md:opacity-0 md:group-hover:opacity-100 transition-opacity truncate max-w-full">
                        Notes: {order.notes}
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
              </div>
            ));
          })()
        )}
      </div>
    </div>
  );
}
