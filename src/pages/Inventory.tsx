import React, { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, updateDoc, doc, deleteDoc, serverTimestamp, increment } from 'firebase/firestore';
import { Plus, Search, Package, Edit2, Trash2, Save, X, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatCurrency, cn } from '../lib/utils';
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
  description: string;
  createdAt: any;
}

export function Inventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [newProduct, setNewProduct] = useState({
    name: '',
    originalPrice: '',
    costPrice: '',
    discountPrice: '',
    stock: '',
    imageUrl: '',
    category: 'Ph Cover',
    description: '',
    modelsStock: {} as { [color: string]: { [model: string]: string } }
  });
  const [activeColorTab, setActiveColorTab] = useState<string | null>(null);
  const [newColorInput, setNewColorInput] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
      setProducts(docs);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'products');
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    
    const originalPrice = parseFloat(newProduct.originalPrice) || 0;
    const costPrice = parseFloat(newProduct.costPrice) || 0;
    const discountPrice = parseFloat(newProduct.discountPrice) || 0;
    const initialQty = parseInt(newProduct.stock as string);
    const stock = isNaN(initialQty) ? 0 : initialQty;

    try {
      if (newProduct.imageUrl && newProduct.imageUrl.length > 1300000) {
        throw new Error("Photo is too large. Please use a smaller image (under 800KB recommended).");
      }

      let totalStock = 0;
      let finalModelsStock: { [color: string]: { [model: string]: number } } | undefined = undefined;

      if (newProduct.category === 'Ph Cover') {
        finalModelsStock = {};
        Object.entries(newProduct.modelsStock).forEach(([color, models]) => {
          finalModelsStock![color] = {};
          IPHONE_MODELS.forEach(model => {
            const val = parseInt(models[model] || '0') || 0;
            finalModelsStock![color][model] = Math.max(0, val);
            totalStock += Math.max(0, val);
          });
        });
      } else {
        totalStock = parseInt(newProduct.stock as string) || 0;
      }

      const productData: any = {
        name: newProduct.name,
        originalPrice: originalPrice,
        costPrice: costPrice,
        stock: totalStock,
        modelsStock: finalModelsStock,
        imageUrl: newProduct.imageUrl || '',
        category: newProduct.category || 'Ph Cover',
        description: newProduct.description || '',
        createdAt: serverTimestamp()
      };

      if (newProduct.discountPrice) {
        productData.discountPrice = discountPrice;
      } else {
        productData.discountPrice = originalPrice;
      }

      await addDoc(collection(db, 'products'), productData);
      setNewProduct({ name: '', originalPrice: '', costPrice: '', discountPrice: '', stock: '', imageUrl: '', category: 'Ph Cover', description: '', modelsStock: {} });
      setActiveColorTab(null);
      setNewColorInput('');
      setShowAddForm(false);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to add product. Please check your connection and permissions.");
      if (err.message?.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, 'products');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>, type: 'new' | 'edit') => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 800000) {
        setError("Image size exceeds limit. Please use a file under 800KB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'new') {
          setNewProduct(prev => ({ ...prev, imageUrl: reader.result as string }));
        } else if (editingProduct) {
          setEditingProduct({ ...editingProduct, imageUrl: reader.result as string });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setIsSubmitting(true);
    setError(null);

    try {
      if (editingProduct.imageUrl && editingProduct.imageUrl.length > 1300000) {
        throw new Error("Photo is too large. Please use a smaller image (under 800KB recommended).");
      }

      const productRef = doc(db, 'products', editingProduct.id);
      
      let totalStock = 0;
      let finalModelsStock: { [color: string]: { [model: string]: number } } | undefined = undefined;

      if (editingProduct.category === 'Ph Cover' && editingProduct.modelsStock) {
        finalModelsStock = {};
        // Use IPHONE_MODELS to ensure we iterate through all possible models 
        // and keep the data structure consistent
        Object.entries(editingProduct.modelsStock).forEach(([color, models]) => {
          finalModelsStock![color] = {};
          IPHONE_MODELS.forEach(model => {
            const val = models[model];
            const qty = Math.max(0, parseInt(val as any) || 0);
            finalModelsStock![color][model] = qty;
            totalStock += qty;
          });
        });
      } else {
        totalStock = Number(editingProduct.stock) || 0;
      }

      const updateData: any = {
        name: editingProduct.name,
        originalPrice: Number(editingProduct.originalPrice),
        costPrice: Number(editingProduct.costPrice) || 0,
        discountPrice: Number(editingProduct.discountPrice) || Number(editingProduct.originalPrice),
        stock: totalStock,
        modelsStock: finalModelsStock,
        category: editingProduct.category || 'Ph Cover',
        description: editingProduct.description || '',
        imageUrl: editingProduct.imageUrl || '',
        updatedAt: serverTimestamp()
      };

      await updateDoc(productRef, updateData);
      setEditingProduct(null);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to update product.");
      if (err.message?.includes('permission')) {
        handleFirestoreError(err, OperationType.UPDATE, `products/${editingProduct.id}`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'products', id));
      setDeletingId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Inventory</h1>
            <p className="text-xs text-slate-500">Manage your store's stock and catalog.</p>
          </div>
          <button
            onClick={() => {
              setError(null);
              setActiveColorTab(null);
              setNewColorInput('');
              setShowAddForm(true);
            }}
            className="flex items-center justify-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-slate-200 active:scale-95 transition-all"
          >
            <Plus size={18} />
            Add New
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-slate-900 transition-colors" size={18} />
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all text-sm"
          />
        </div>
      </div>

      {/* Add Product Modal */}
      <AnimatePresence>
        {showAddForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">New Product</h2>
                <button onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-slate-900 transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleAddProduct} className="p-6 space-y-4">
                {error && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3 text-red-600 text-sm">
                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                    <p>{error}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-1 space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Product Photo</label>
                      <div className="flex flex-col items-center gap-4 p-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 relative group transition-all hover:bg-slate-100">
                        {newProduct.imageUrl ? (
                          <div className="relative w-full aspect-square rounded-lg overflow-hidden border border-slate-200">
                             <img src={newProduct.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                             <button 
                               type="button"
                               onClick={() => setNewProduct(prev => ({ ...prev, imageUrl: '' }))}
                               className="absolute top-2 right-2 p-1.5 bg-white/90 rounded-full shadow-sm text-red-500 hover:text-red-700 transition-colors"
                             >
                               <X size={14} />
                             </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-2 py-4">
                            <Plus size={24} className="text-slate-400" />
                            <span className="text-xs text-slate-500 font-medium text-center">Select photo<br/>(Max 800KB)</span>
                          </div>
                        )}
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleImageChange(e, 'new')}
                          disabled={isSubmitting}
                          className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-1 space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Product Name</label>
                      <input required value={newProduct.name || ''} onChange={e => setNewProduct({...newProduct, name: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Category</label>
                      <select 
                        value={newProduct.category || 'Ph Cover'} 
                        onChange={e => setNewProduct({...newProduct, category: e.target.value})} 
                        className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none bg-white"
                      >
                        <option value="Ph Cover">Ph Cover</option>
                        <option value="Keychains">Keychains</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Initial Stock</label>
                      <input 
                        required={newProduct.category !== 'Ph Cover'} 
                        disabled={newProduct.category === 'Ph Cover'}
                        type="number" 
                        min="0"
                        value={newProduct.category === 'Ph Cover' ? Object.values(newProduct.modelsStock).reduce((total, colorObj) => total + Object.values(colorObj).reduce((sum, qty) => sum + (parseInt(qty as string) || 0), 0), 0) : newProduct.stock} 
                        onChange={e => setNewProduct({...newProduct, stock: e.target.value})} 
                        className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none bg-slate-50 disabled:text-slate-400" 
                        placeholder={newProduct.category === 'Ph Cover' ? "Calculated" : "Enter qty"}
                      />
                    </div>
                  </div>

                  {newProduct.category === 'Ph Cover' && (
                    <div className="md:col-span-2 p-4 bg-slate-50 rounded-xl space-y-4 border border-slate-100">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Colors & Stock</h4>
                        </div>
                        
                        {/* Color Selection Toggles */}
                        <div className="flex flex-wrap gap-2 px-2">
                          {Object.keys(newProduct.modelsStock).map(color => (
                            <div key={color} className="flex items-center">
                              <button
                                type="button"
                                onClick={() => setActiveColorTab(color)}
                                className={cn(
                                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all border",
                                  activeColorTab === color 
                                    ? "bg-slate-900 text-white border-slate-900" 
                                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                                )}
                              >
                                {color}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = { ...newProduct.modelsStock };
                                  delete updated[color];
                                  setNewProduct({ ...newProduct, modelsStock: updated });
                                  if (activeColorTab === color) setActiveColorTab(Object.keys(updated)[0] || null);
                                }}
                                className="ml-1 text-red-400 hover:text-red-500 p-1"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                          <div className="flex items-center gap-1 ml-2">
                            <input
                              placeholder="New color..."
                              value={newColorInput}
                              onChange={e => setNewColorInput(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (newColorInput.trim()) {
                                    setNewProduct({
                                      ...newProduct,
                                      modelsStock: { ...newProduct.modelsStock, [newColorInput.trim()]: {} }
                                    });
                                    setActiveColorTab(newColorInput.trim());
                                    setNewColorInput('');
                                  }
                                }
                              }}
                              className="px-2 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none w-24"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (newColorInput.trim()) {
                                  setNewProduct({
                                    ...newProduct,
                                    modelsStock: { ...newProduct.modelsStock, [newColorInput.trim()]: {} }
                                  });
                                  setActiveColorTab(newColorInput.trim());
                                  setNewColorInput('');
                                }
                              }}
                              className="p-1 bg-slate-200 rounded-lg text-slate-600"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        </div>

                        {activeColorTab ? (
                          <div className="p-4 bg-white rounded-xl border border-slate-200">
                            <div className="flex items-center justify-between mb-3">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Stock for {activeColorTab}</p>
                              <div className="flex gap-2">
                                {[5, 10, 20].map(val => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() => {
                                      const updatedStock = { ...(newProduct.modelsStock[activeColorTab] || {}) };
                                      IPHONE_MODELS.forEach(m => updatedStock[m] = val as any);
                                      setNewProduct({
                                        ...newProduct,
                                        modelsStock: {
                                          ...newProduct.modelsStock,
                                          [activeColorTab]: updatedStock
                                        }
                                      });
                                    }}
                                    className="text-[9px] font-bold px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded transition-colors"
                                  >
                                    All {val}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {IPHONE_MODELS.map(model => (
                                <div key={model} className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 truncate block px-1">{model}</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="0"
                                    value={newProduct.modelsStock[activeColorTab]?.[model] ?? ''}
                                    onChange={e => {
                                      const val = e.target.value;
                                      if (val === '' || /^\d*$/.test(val)) {
                                        setNewProduct({
                                          ...newProduct,
                                          modelsStock: {
                                            ...newProduct.modelsStock,
                                            [activeColorTab]: {
                                              ...(newProduct.modelsStock[activeColorTab] || {}),
                                              [model]: val
                                            }
                                          }
                                        });
                                      }
                                    }}
                                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-6 text-slate-400 text-xs italic">
                            Select or add a color to manage stock by model.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Cost Price (MMK)</label>
                    <input required type="number" value={newProduct.costPrice || ''} onChange={e => setNewProduct({...newProduct, costPrice: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" placeholder="What you paid" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Original Price (MMK)</label>
                    <input required type="number" value={newProduct.originalPrice || ''} onChange={e => setNewProduct({...newProduct, originalPrice: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Discount Price (MMK) <span className="text-slate-400 font-normal">(Optional)</span></label>
                    <input type="number" value={newProduct.discountPrice || ''} onChange={e => setNewProduct({...newProduct, discountPrice: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" placeholder="Leave empty for no discount" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Description</label>
                  <textarea rows={2} value={newProduct.description || ''} onChange={e => setNewProduct({...newProduct, description: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button type="button" disabled={isSubmitting} onClick={() => setShowAddForm(false)} className="px-6 py-2 text-slate-600 font-medium hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                  <button 
                    type="submit" 
                    disabled={isSubmitting}
                    className="px-6 py-2 bg-slate-900 text-white font-medium rounded-lg hover:bg-slate-800 transition-all shadow-md flex items-center gap-2 disabled:bg-slate-400"
                  >
                    {isSubmitting && <Loader2 size={18} className="animate-spin" />}
                    {isSubmitting ? 'Creating...' : 'Create Product'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Product Modal */}
      <AnimatePresence>
        {editingProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">Edit Product</h2>
                <button onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-slate-900 transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleEditProduct} className="p-6 space-y-4">
                {error && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex items-start gap-3 text-red-600 text-sm">
                    <AlertCircle size={18} className="shrink-0 mt-0.5" />
                    <p>{error}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-1 space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Product Photo</label>
                      <div className="flex flex-col items-center gap-4 p-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50 relative group transition-all hover:bg-slate-100">
                        {editingProduct.imageUrl ? (
                          <div className="relative w-full aspect-square rounded-lg overflow-hidden border border-slate-200">
                             <img src={editingProduct.imageUrl} alt="Preview" className="w-full h-full object-cover" />
                             <button 
                               type="button"
                               onClick={() => setEditingProduct({...editingProduct, imageUrl: ''})}
                               className="absolute top-2 right-2 p-1.5 bg-white/90 rounded-full shadow-sm text-red-500 hover:text-red-700 transition-colors"
                             >
                               <X size={14} />
                             </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-2 py-4">
                            <Plus size={24} className="text-slate-400" />
                            <span className="text-xs text-slate-500 font-medium text-center">Change photo<br/>(Max 800KB)</span>
                          </div>
                        )}
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleImageChange(e, 'edit')}
                          disabled={isSubmitting}
                          className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-1 space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Product Name</label>
                      <input required value={editingProduct.name || ''} onChange={e => setEditingProduct({...editingProduct, name: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Category</label>
                      <select 
                        value={editingProduct.category || 'Ph Cover'} 
                        onChange={e => setEditingProduct({...editingProduct, category: e.target.value})} 
                        className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none bg-white"
                      >
                        <option value="Ph Cover">Ph Cover</option>
                        <option value="Keychains">Keychains</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-slate-700">Stock</label>
                      <input 
                        required={editingProduct.category !== 'Ph Cover'} 
                        disabled={editingProduct.category === 'Ph Cover'}
                        type="number" 
                        min="0"
                        value={editingProduct.category === 'Ph Cover' && editingProduct.modelsStock ? Object.values(editingProduct.modelsStock).reduce((total, colorObj) => total + Object.values(colorObj).reduce((sum, qty) => sum + (parseInt(qty as any) || 0), 0), 0) : (editingProduct.stock ?? '')} 
                        onChange={e => {
                          const val = e.target.value;
                          setEditingProduct({...editingProduct, stock: parseInt(val) || 0});
                        }} 
                        className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none bg-slate-50 disabled:text-slate-400" 
                        placeholder="Calculated"
                      />
                    </div>
                  </div>

                  {editingProduct.category === 'Ph Cover' && (
                    <div className="md:col-span-2 p-4 bg-slate-50 rounded-xl space-y-4 border border-slate-100">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between px-2">
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Colors & Stock</h4>
                        </div>
                        
                        <div className="flex flex-wrap gap-2 px-2">
                          {Object.keys(editingProduct.modelsStock || {}).map(color => (
                            <div key={color} className="flex items-center">
                              <button
                                type="button"
                                onClick={() => setActiveColorTab(color)}
                                className={cn(
                                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all border",
                                  activeColorTab === color 
                                    ? "bg-slate-900 text-white border-slate-900" 
                                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                                )}
                              >
                                {color}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = { ...(editingProduct.modelsStock || {}) };
                                  delete updated[color];
                                  setEditingProduct({ ...editingProduct, modelsStock: updated });
                                  if (activeColorTab === color) setActiveColorTab(Object.keys(updated)[0] || null);
                                }}
                                className="ml-1 text-red-400 hover:text-red-500 p-1"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}
                          <div className="flex items-center gap-1 ml-2">
                            <input
                              placeholder="New color..."
                              value={newColorInput}
                              onChange={e => setNewColorInput(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (newColorInput.trim()) {
                                    setEditingProduct({
                                      ...editingProduct,
                                      modelsStock: { ...(editingProduct.modelsStock || {}), [newColorInput.trim()]: {} }
                                    });
                                    setActiveColorTab(newColorInput.trim());
                                    setNewColorInput('');
                                  }
                                }
                              }}
                              className="px-2 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none w-24"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (newColorInput.trim()) {
                                  setEditingProduct({
                                    ...editingProduct,
                                    modelsStock: { ...(editingProduct.modelsStock || {}), [newColorInput.trim()]: {} }
                                  });
                                  setActiveColorTab(newColorInput.trim());
                                  setNewColorInput('');
                                }
                              }}
                              className="p-1 bg-slate-200 rounded-lg text-slate-600"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        </div>

                        {activeColorTab && editingProduct.modelsStock ? (
                          <div className="p-4 bg-white rounded-xl border border-slate-200">
                            <div className="flex items-center justify-between mb-3">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Stock for {activeColorTab}</p>
                              <div className="flex gap-2">
                                {[5, 10, 20].map(val => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() => {
                                      const updatedStock = { ...(editingProduct.modelsStock![activeColorTab] || {}) };
                                      IPHONE_MODELS.forEach(m => updatedStock[m] = val as any);
                                      setEditingProduct({
                                        ...editingProduct,
                                        modelsStock: {
                                          ...editingProduct.modelsStock!,
                                          [activeColorTab]: updatedStock
                                        }
                                      });
                                    }}
                                    className="text-[9px] font-bold px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded transition-colors"
                                  >
                                    All {val}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {IPHONE_MODELS.map(model => (
                                <div key={model} className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 truncate block px-1">{model}</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="0"
                                    value={editingProduct.modelsStock?.[activeColorTab]?.[model] ?? ''}
                                    onChange={e => {
                                      const val = e.target.value;
                                      if (val === '' || /^\d*$/.test(val)) {
                                        setEditingProduct({
                                          ...editingProduct,
                                          modelsStock: {
                                            ...(editingProduct.modelsStock || {}),
                                            [activeColorTab]: {
                                              ...(editingProduct.modelsStock?.[activeColorTab] || {}),
                                              [model]: val as any
                                            }
                                          }
                                        });
                                      }
                                    }}
                                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-6 text-slate-400 text-xs italic">
                            Select or add a color to manage stock by model.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Cost Price (MMK)</label>
                    <input required type="number" value={editingProduct.costPrice ?? ''} onChange={e => setEditingProduct({...editingProduct, costPrice: parseFloat(e.target.value) || 0})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Original Price (MMK)</label>
                    <input required type="number" value={editingProduct.originalPrice ?? ''} onChange={e => setEditingProduct({...editingProduct, originalPrice: parseFloat(e.target.value) || 0})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-700">Discount Price (MMK)</label>
                    <input type="number" value={editingProduct.discountPrice ?? ''} onChange={e => setEditingProduct({...editingProduct, discountPrice: parseFloat(e.target.value) || 0})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Description</label>
                  <textarea rows={2} value={editingProduct.description || ''} onChange={e => setEditingProduct({...editingProduct, description: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900/5 focus:outline-none" />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button type="button" disabled={isSubmitting} onClick={() => setEditingProduct(null)} className="px-6 py-2 text-slate-600 font-medium hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                  <button 
                    type="submit" 
                    disabled={isSubmitting}
                    className="px-6 py-2 bg-slate-900 text-white font-medium rounded-lg hover:bg-slate-800 transition-all shadow-md flex items-center gap-2 disabled:bg-slate-400"
                  >
                    {isSubmitting && <Loader2 size={18} className="animate-spin" />}
                    {isSubmitting ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingId && (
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
              <h3 className="text-xl font-bold text-slate-900 mb-2">Delete Product?</h3>
              <p className="text-slate-500 mb-8 text-sm">Action cannot be undone. Product will be removed from inventory.</p>
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => setDeletingId(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => handleDelete(deletingId)}
                  className="px-4 py-2 bg-red-500 text-white rounded-xl font-medium hover:bg-red-600 transition-colors shadow-lg shadow-red-100"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Product List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="animate-spin text-slate-300" size={32} />
          <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">Loading Stock</span>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="text-center py-20 text-slate-400 font-medium">No products found.</div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4 pb-12">
          {filteredProducts.map((product) => (
            <motion.div
              layout
              key={product.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col group"
            >
              <div className="relative aspect-[4/3] bg-slate-100">
                {product.imageUrl ? (
                  <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Package size={48} />
                  </div>
                )}
                <div className="absolute top-3 left-3">
                  <span className="bg-white px-2.5 py-1 rounded-lg text-[10px] font-bold text-slate-900 shadow-sm uppercase tracking-tight">
                    {product.category || 'General'}
                  </span>
                </div>
                <div className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => {
                    setEditingProduct(product);
                    const colors = Object.keys(product.modelsStock || {});
                    setActiveColorTab(colors[0] || null);
                  }} className="p-2 bg-white rounded-xl text-slate-600 hover:text-slate-900 shadow-sm">
                    <Edit2 size={16} />
                  </button>
                  <button onClick={() => setDeletingId(product.id)} className="p-2 bg-white rounded-xl text-red-500 shadow-sm">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="p-2.5 sm:p-4 flex-1 flex flex-col">
                <h3 className="font-bold text-slate-900 line-clamp-1 mb-0.5 sm:mb-1 text-xs sm:text-base">{product.name}</h3>
                <div className="flex flex-wrap items-baseline gap-1 sm:gap-2 mb-2 sm:mb-4">
                  <span className="text-sm sm:text-lg font-black text-slate-900 font-mono tracking-tighter">{formatCurrency(product.discountPrice)}</span>
                  {product.discountPrice < product.originalPrice && (
                    <span className="text-[10px] sm:text-xs text-slate-400 line-through decoration-red-500/30 font-mono">{formatCurrency(product.originalPrice)}</span>
                  )}
                </div>

                <div className="mt-auto pt-2 sm:pt-4 border-t border-slate-50">
                  <div className="flex flex-col">
                    <span className="text-[8px] sm:text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5 sm:mb-1">In Stock</span>
                    <span className={cn(
                      "text-base sm:text-xl font-black tabular-nums",
                      product.stock > 10 ? "text-slate-900" : product.stock > 0 ? "text-amber-500" : "text-red-500"
                    )}>
                      {product.stock}
                    </span>
                  </div>
                </div>

                {/* Mobile Controls */}
                <div className="md:hidden grid grid-cols-2 gap-1.5 mt-2 sm:mt-4 pt-2 sm:pt-4 border-t border-slate-50">
                  <button onClick={() => {
                    setEditingProduct(product);
                    const colors = Object.keys(product.modelsStock || {});
                    setActiveColorTab(colors[0] || null);
                  }} className="flex items-center justify-center gap-1 py-2 bg-slate-50 text-slate-600 rounded-lg text-[10px] font-bold">
                    <Edit2 size={12} />
                    Edit
                  </button>
                  <button onClick={() => setDeletingId(product.id)} className="flex items-center justify-center gap-1 py-2 bg-red-50 text-red-500 rounded-lg text-[10px] font-bold">
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
