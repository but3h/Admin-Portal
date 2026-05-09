import React, { useEffect, useState } from 'react';
import { db } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { ShoppingBag, TrendingUp, DollarSign, Package, PieChart as PieChartIcon } from 'lucide-react';
import { formatCurrency, cn } from '../lib/utils';
import { motion } from 'motion/react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area, Legend, PieChart, Pie, Cell 
} from 'recharts';
import { startOfDay, format, subDays, isWithinInterval } from 'date-fns';

interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  priceAtOrder: number;
  costAtOrder: number;
}

interface Order {
  id: string;
  totalAmount: number;
  status: 'pending' | 'completed' | 'cancelled';
  items: OrderItem[];
  createdAt: any;
}

interface PerformanceData {
  date: string;
  revenue: number;
  profit: number;
}

interface Product {
  id: string;
  costPrice: number;
}

const COLORS = ['#0f172a', '#334155', '#64748b', '#94a3b8', '#cbd5e1'];

export function Dashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qOrders = query(collection(db, 'orders'), orderBy('createdAt', 'asc'));
    const qProducts = query(collection(db, 'products'));

    const unsubOrders = onSnapshot(qOrders, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Order));
      setOrders(docs);
      if (products.length > 0) setLoading(false);
    });

    const unsubProducts = onSnapshot(qProducts, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, costPrice: doc.data().costPrice || 0 } as Product));
      setProducts(docs);
      if (orders.length > 0) setLoading(false);
    });

    return () => {
      unsubOrders();
      unsubProducts();
    };
  }, [orders.length, products.length]);

  const completedOrders = orders.filter(o => o.status === 'completed');

  const getProductCost = (item: OrderItem) => {
    if (item.costAtOrder > 0) return item.costAtOrder;
    const currentProduct = products.find(p => p.id === item.productId);
    return currentProduct?.costPrice || 0;
  };

  // Core metrics
  const totalRevenue = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalProfit = completedOrders.reduce((sum, o) => {
    const cost = o.items.reduce((c, item) => c + (getProductCost(item) * item.quantity), 0);
    return sum + (o.totalAmount - cost);
  }, 0);
  const averageOrderValue = completedOrders.length > 0 ? totalRevenue / completedOrders.length : 0;

  // Chart data: Last 7 days
  const last7Days = Array.from({ length: 7 }).map((_, i) => {
    const date = subDays(new Date(), i);
    return format(date, 'MMM dd');
  }).reverse();

  const dailyData: PerformanceData[] = last7Days.map(dayStr => {
    const filtered = completedOrders.filter(o => {
      if (!o.createdAt?.toDate) return false;
      return format(o.createdAt.toDate(), 'MMM dd') === dayStr;
    });

    const revenue = filtered.reduce((sum, o) => sum + o.totalAmount, 0);
    const profit = filtered.reduce((sum, o) => {
      const cost = o.items.reduce((c, item) => c + (getProductCost(item) * item.quantity), 0);
      return sum + (o.totalAmount - cost);
    }, 0);

    return { date: dayStr, revenue, profit };
  });

  // Best sellers (by quantity)
  const productStats = completedOrders.reduce((acc: any, o) => {
    o.items.forEach(item => {
      if (!acc[item.name]) {
        acc[item.name] = { name: item.name, quantity: 0, revenue: 0, profit: 0 };
      }
      acc[item.name].quantity += item.quantity;
      acc[item.name].revenue += item.priceAtOrder * item.quantity;
      acc[item.name].profit += (item.priceAtOrder - getProductCost(item)) * item.quantity;
    });
    return acc;
  }, {});

  const bestSellers = Object.values(productStats)
    .sort((a: any, b: any) => b.quantity - a.quantity)
    .slice(0, 5);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse flex flex-col items-center gap-4 text-slate-400">
          <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center">
            <TrendingUp size={24} />
          </div>
          <span className="text-sm font-bold uppercase tracking-widest">Crunching numbers...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Analytics Dashboard</h1>
        <p className="text-sm text-slate-500 font-medium">Visualizing your store performance and profitability.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Revenue', value: formatCurrency(totalRevenue), icon: DollarSign, color: 'bg-indigo-50 text-indigo-600' },
          { label: 'Total Profit', value: formatCurrency(totalProfit), icon: TrendingUp, color: 'bg-emerald-50 text-emerald-600' },
          { label: 'Completed Orders', value: completedOrders.length, icon: ShoppingBag, color: 'bg-slate-50 text-slate-900' },
          { label: 'Avg. Order', value: formatCurrency(averageOrderValue), icon: Package, color: 'bg-amber-50 text-amber-600' },
        ].map((kpi, i) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              key={kpi.label}
              className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm shadow-slate-100 flex flex-col gap-4"
            >
              <div className={cn("w-10 h-10 rounded-2xl flex items-center justify-center", kpi.color)}>
                <Icon size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">{kpi.label}</p>
                <p className="text-xl font-black text-slate-900 font-mono tracking-tighter">{kpi.value}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="lg:col-span-2 bg-white p-6 md:p-8 rounded-[2rem] border border-slate-200 shadow-sm"
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Revenue vs Profit</h3>
              <p className="text-xs text-slate-400 font-medium">Revenue (Total Sales) vs Profit (Net Gains). <span className="text-slate-300">Costs are tracked per item.</span></p>
            </div>
            <div className="flex gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-slate-900" />
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Revenue</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Profit</span>
              </div>
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f172a" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#0f172a" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }}
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }}
                />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '16px', 
                    border: 'none', 
                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                    padding: '12px'
                  }}
                  itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                />
                <Area 
                  type="monotone" 
                  dataKey="revenue" 
                  stroke="#0f172a" 
                  strokeWidth={3}
                  fillOpacity={1} 
                  fill="url(#colorRevenue)" 
                />
                <Area 
                  type="monotone" 
                  dataKey="profit" 
                  stroke="#10b981" 
                  strokeWidth={3}
                  fillOpacity={1} 
                  fill="url(#colorProfit)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Top Products */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm"
        >
          <div className="flex items-center gap-3 mb-8">
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
              <PieChartIcon size={16} />
            </div>
            <h3 className="font-bold text-slate-900">Best Sellers</h3>
          </div>

          <div className="space-y-6">
            {bestSellers.length === 0 ? (
              <div className="text-center py-12 text-slate-400 italic text-sm">No sales data yet.</div>
            ) : bestSellers.map((item: any, i) => (
              <div key={item.name} className="flex items-center justify-between group">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center font-bold text-xs text-slate-400 group-hover:bg-slate-900 group-hover:text-white transition-all">
                    {i + 1}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 line-clamp-1">{item.name}</p>
                    <p className="text-[10px] font-medium text-slate-400">{item.quantity} sold</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-black text-slate-900 font-mono tracking-tighter">{formatCurrency(item.revenue)}</p>
                  <p className="text-[9px] font-bold text-emerald-500">+{formatCurrency(item.profit)} profit</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Projections or Inventory Health */}
      <div className="grid grid-cols-1 gap-4">
        <motion.div 
           initial={{ opacity: 0, scale: 0.95 }}
           animate={{ opacity: 1, scale: 1 }}
           transition={{ delay: 0.6 }}
           className="bg-emerald-500 text-white p-8 rounded-[2rem] relative overflow-hidden"
        >
          <div className="relative z-10">
            <h3 className="text-xl font-bold mb-2">Monthly Target</h3>
            <div className="flex items-baseline gap-2 mb-1">
              <span className="text-4xl font-black font-mono tracking-tight">{(totalRevenue / 1000000).toFixed(1)}M</span>
              <span className="text-emerald-100 text-sm font-medium">/ 5.0M MMK</span>
            </div>
            <div className="w-full h-2 bg-white/20 rounded-full mt-4 overflow-hidden">
               <motion.div 
                 initial={{ width: 0 }}
                 animate={{ width: `${Math.min(100, (totalRevenue / 5000000) * 100)}%` }}
                 className="h-full bg-white transition-all duration-1000"
               />
            </div>
          </div>
          <TrendingUp size={120} className="absolute -bottom-4 -right-10 text-white/10 rotate-12" />
        </motion.div>
      </div>
    </div>
  );
}
