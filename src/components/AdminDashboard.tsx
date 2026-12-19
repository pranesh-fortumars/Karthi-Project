import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  AreaChart,
  Area,
} from 'recharts';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Calculator,
  CreditCard,
  Download,
  FileText,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Package,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Truck,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  Branch,
  Category,
  Coupon,
  Customer,
  Employee,
  Expense,
  Order,
  Product,
  ReturnRecord,
  StoreSettings,
  Supplier,
  TaxRate,
  UserProfile,
} from '../types.ts';
import {
  downloadCSV,
  formatDate,
  formatDateTime,
  formatINR,
  formatINRCompact,
  slugify,
  todayISO,
} from '../lib/format.ts';
import { authFetch } from '../lib/firebase.ts';
import PosTerminal from './PosTerminal.tsx';
import ProductQrModal from './ProductQrModal.tsx';
import {
  CustomerCrmDrawer,
  MarketingCmsPanel,
  PaymentsLedgerPanel,
  SupportNotificationsPanel,
} from './AdminExtraPanels.tsx';

type Section =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'payments'
  | 'products'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'expenses'
  | 'returns'
  | 'coupons'
  | 'marketing'
  | 'employees'
  | 'support'
  | 'reports'
  | 'settings'
  | 'audit';

interface Props {
  user: UserProfile;
  settings: StoreSettings | null;
  branches: Branch[];
  categories: Category[];
  products: Product[];
  onRefreshStorefront: () => void;
  onOpenInvoice: (order: Order) => void;
  onBackToStore: () => void;
}

const CHART_COLORS = ['#B08D57', '#171614', '#B67D7E', '#6D7A6E', '#8E877B'];

export default function AdminDashboard({
  user,
  settings,
  branches,
  categories,
  products,
  onRefreshStorefront,
  onOpenInvoice,
  onBackToStore,
}: Props) {
  const [section, setSection] = useState<Section>('dashboard');
  const [dash, setDash] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [branchStockRows, setBranchStockRows] = useState<any[]>([]);
  const [taxRates, setTaxRates] = useState<TaxRate[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [toast, setToast] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderSourceFilter, setOrderSourceFilter] = useState('ALL');
  const [qrItem, setQrItem] = useState<{ name: string; sku: string; barcode: string; size: string; color: string; price: number } | null>(null);

  // Forms
  const [newProd, setNewProd] = useState({ name: '', categoryId: categories[0]?.id ?? 1, sku: '', barcode: '', hsnCode: '6204', fabric: 'Pure Silk', price: '', costPrice: '', description: 'Handcrafted boutique piece.', size: 'M', color: 'Ivory', stockQty: '5' });
  const [newCatName, setNewCatName] = useState('');
  const [adjForm, setAdjForm] = useState({ variantId: 0, qtyDelta: '1', movementType: 'ADJUSTMENT', notes: 'Physical stock count' });
  const [transferForm, setTransferForm] = useState({ fromBranchId: branches[0]?.id ?? 1, toBranchId: branches[1]?.id ?? 2, variantId: 0, quantity: '1' });
  const [newSup, setNewSup] = useState({ name: '', phone: '', gstin: '', contactPerson: '' });
  const [newPo, setNewPo] = useState({ supplierId: 0, variantId: 0, quantity: '5', unitCost: '1500', taxRate: '5', paidAmount: '0' });
  const [newExp, setNewExp] = useState({ category: 'MISCELLANEOUS', title: '', amount: '', expenseDate: todayISO(), paymentMethod: 'UPI', vendorName: '' });
  const [newCoupon, setNewCoupon] = useState({ code: '', description: '', discountType: 'PERCENT', discountValue: '10', minOrderAmount: '2000', validFrom: todayISO(), validUntil: '2027-12-31' });
  const [newEmp, setNewEmp] = useState({ fullName: '', phone: '', roleTitle: 'Sales Associate', salaryMonthly: '25000', joiningDate: todayISO() });
  const [newTax, setNewTax] = useState({ name: '', rate: '12', hsnCode: '6204' });
  const [settingsDraft, setSettingsDraft] = useState<Partial<StoreSettings>>({});
  const [payModalOrder, setPayModalOrder] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [crmCustomerId, setCrmCustomerId] = useState<number | null>(null);
  const [newVariant, setNewVariant] = useState({ productId: products[0]?.id ?? 0, size: 'L', color: 'Champagne', stockQty: '5' });
  const [supPayModal, setSupPayModal] = useState<Supplier | null>(null);
  const [supPayAmount, setSupPayAmount] = useState('');
  const [supPayMethod, setSupPayMethod] = useState('BANK_TRANSFER');
  const [newBranch, setNewBranch] = useState({ code: '', name: '', address: '', city: '', state: 'Karnataka', phone: '' });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const populateDemoAdminData = () => {
    setDash({
      kpis: {
        todaySales: 84500,
        totalRevenue: 1485000,
        grossProfit: 642000,
        netProfit: 485000,
        inventoryValuation: 2150000,
        pendingPayments: 42000,
        lowStockCount: 2,
        totalCustomers: 318,
      },
      salesTrend: [
        { date: 'Mon', online: 42000, pos: 68000 },
        { date: 'Tue', online: 55000, pos: 74000 },
        { date: 'Wed', online: 48000, pos: 82000 },
        { date: 'Thu', online: 61000, pos: 91000 },
        { date: 'Fri', online: 78000, pos: 112000 },
        { date: 'Sat', online: 95000, pos: 145000 },
        { date: 'Sun', online: 84000, pos: 128000 },
      ],
      categoryRevenue: [
        { name: 'Banarasi Sarees', value: 580000 },
        { name: 'Bridal Lehengas', value: 490000 },
        { name: 'Chanderi Kurtis', value: 210000 },
        { name: 'Resort Dresses', value: 125000 },
        { name: 'Zari Blouses', value: 80000 },
      ],
      paymentBreakdown: [
        { name: 'UPI', value: 680000 },
        { name: 'CARD', value: 540000 },
        { name: 'CASH', value: 265000 },
      ],
      lowStockItems: [
        { id: 201, productName: 'Noor Champagne Zardozi Bridal Lehenga', size: 'S', color: 'Champagne Rose', stockQty: 2 },
        { id: 102, productName: 'Kashi Crimson Katan Banarasi Saree', size: 'Free Size', color: 'Champagne Ivory', stockQty: 4 },
      ],
    });
    setOrders([
      { id: 1, orderNumber: 'ZI-1042', invoiceNumber: 'INV-ZI-1042', channel: 'ONLINE', status: 'DELIVERED', paymentStatus: 'PAID', paymentMethod: 'UPI', customerName: 'Ananya Rao', customerPhone: '+91 98765 43210', grandTotal: '29925.00', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() } as any,
      { id: 2, orderNumber: 'ZI-1043', invoiceNumber: 'INV-ZI-1043', channel: 'POS', status: 'CONFIRMED', paymentStatus: 'PAID', paymentMethod: 'CARD', customerName: 'Meera Krishnan', customerPhone: '+91 98450 11223', grandTotal: '74500.00', createdAt: new Date(Date.now() - 86400000).toISOString() } as any,
    ]);
    setCustomers([
      { id: 1, fullName: 'Ananya Rao', email: 'ananya@zariandivory.in', phone: '+91 98765 43210', loyaltyPoints: 1250, totalSpent: 29925, orderCount: 1 } as any,
      { id: 2, fullName: 'Meera Krishnan', email: 'meera.k@example.com', phone: '+91 98450 11223', loyaltyPoints: 3400, totalSpent: 74500, orderCount: 2 } as any,
    ]);
    setExpenses([
      { id: 1, category: 'Weaver Loom Advance', description: 'Varanasi Katan Silk Batch #14', amount: '125000.00', expenseDate: new Date().toISOString().slice(0, 10) } as any,
      { id: 2, category: 'Salon Rent & Utilities', description: 'Indiranagar Flagship', amount: '85000.00', expenseDate: new Date().toISOString().slice(0, 10) } as any,
    ]);
    setSuppliers([
      { id: 1, name: 'Kashi Handloom Guild', contactPerson: 'Rameshwar Prasad', phone: '+91 94152 00112', city: 'Varanasi', balance: '45000.00' } as any,
    ]);
    setPurchases([
      { id: 1, poNumber: 'PO-2026-08', supplierName: 'Kashi Handloom Guild', totalAmount: '185000.00', status: 'RECEIVED', createdAt: new Date().toISOString() } as any,
    ]);
    setReturnsList([
      { id: 1, returnNumber: 'RET-104', orderNumber: 'ZI-1039', type: 'EXCHANGE', reason: 'Size exchange S to M', status: 'APPROVED', refundAmount: '8900.00', createdAt: new Date().toISOString() } as any,
    ]);
  };

  const loadSectionData = async () => {
    try {
      const [dRes, oRes] = await Promise.all([
        authFetch('/api/admin/dashboard'),
        authFetch('/api/admin/orders'),
      ]);
      const isJson = (r: Response) => r.ok && (r.headers.get('content-type') || '').includes('application/json');
      if (isJson(dRes)) {
        setDash(await dRes.json());
      } else {
        setDash({
          kpis: {
            todaySales: 84500,
            totalRevenue: 1485000,
            grossProfit: 642000,
            netProfit: 485000,
            inventoryValuation: 2150000,
            pendingPayments: 42000,
            lowStockCount: 2,
            totalCustomers: 318,
          },
          salesTrend: [
            { date: 'Mon', online: 42000, pos: 68000 },
            { date: 'Tue', online: 55000, pos: 74000 },
            { date: 'Wed', online: 48000, pos: 82000 },
            { date: 'Thu', online: 61000, pos: 91000 },
            { date: 'Fri', online: 78000, pos: 112000 },
            { date: 'Sat', online: 95000, pos: 145000 },
            { date: 'Sun', online: 84000, pos: 128000 },
          ],
          categoryRevenue: [
            { name: 'Banarasi Sarees', value: 580000 },
            { name: 'Bridal Lehengas', value: 490000 },
            { name: 'Chanderi Kurtis', value: 210000 },
            { name: 'Resort Dresses', value: 125000 },
            { name: 'Zari Blouses', value: 80000 },
          ],
          paymentBreakdown: [
            { name: 'UPI', value: 680000 },
            { name: 'CARD', value: 540000 },
            { name: 'CASH', value: 265000 },
          ],
          lowStockItems: [
            { id: 201, productName: 'Noor Champagne Zardozi Bridal Lehenga', size: 'S', color: 'Champagne Rose', stockQty: 2 },
            { id: 102, productName: 'Kashi Crimson Katan Banarasi Saree', size: 'Free Size', color: 'Champagne Ivory', stockQty: 4 },
          ],
        });
      }
      if (isJson(oRes)) {
        setOrders((await oRes.json()).orders ?? []);
      } else {
        setOrders([
          { id: 1, orderNumber: 'ZI-1042', invoiceNumber: 'INV-ZI-1042', channel: 'ONLINE', status: 'DELIVERED', paymentStatus: 'PAID', paymentMethod: 'UPI', customerName: 'Ananya Rao', customerPhone: '+91 98765 43210', grandTotal: '29925.00', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() } as any,
          { id: 2, orderNumber: 'ZI-1043', invoiceNumber: 'INV-ZI-1043', channel: 'POS', status: 'CONFIRMED', paymentStatus: 'PAID', paymentMethod: 'CARD', customerName: 'Meera Krishnan', customerPhone: '+91 98450 11223', grandTotal: '74500.00', createdAt: new Date(Date.now() - 86400000).toISOString() } as any,
        ]);
        setCustomers([
          { id: 1, fullName: 'Ananya Rao', email: 'ananya@zariandivory.in', phone: '+91 98765 43210', loyaltyPoints: 1250, totalSpent: 29925, orderCount: 1 } as any,
          { id: 2, fullName: 'Meera Krishnan', email: 'meera.k@example.com', phone: '+91 98450 11223', loyaltyPoints: 3400, totalSpent: 74500, orderCount: 2 } as any,
        ]);
        setExpenses([
          { id: 1, category: 'Weaver Loom Advance', description: 'Varanasi Katan Silk Batch #14', amount: '125000.00', expenseDate: new Date().toISOString().slice(0, 10) } as any,
          { id: 2, category: 'Salon Rent & Utilities', description: 'Indiranagar Flagship', amount: '85000.00', expenseDate: new Date().toISOString().slice(0, 10) } as any,
        ]);
        setSuppliers([
          { id: 1, name: 'Kashi Handloom Guild', contactPerson: 'Rameshwar Prasad', phone: '+91 94152 00112', city: 'Varanasi', balance: '45000.00' } as any,
        ]);
        setPurchases([
          { id: 1, poNumber: 'PO-2026-08', supplierName: 'Kashi Handloom Guild', totalAmount: '185000.00', status: 'RECEIVED', createdAt: new Date().toISOString() } as any,
        ]);
        setReturnsList([
          { id: 1, returnNumber: 'RET-104', orderNumber: 'ZI-1039', type: 'EXCHANGE', reason: 'Size exchange S to M', status: 'APPROVED', refundAmount: '8900.00', createdAt: new Date().toISOString() } as any,
        ]);
      }

      if (section === 'inventory' || section === 'purchases') {
        const [mRes, bsRes, sRes, poRes] = await Promise.all([
          authFetch('/api/admin/inventory/movements'),
          authFetch('/api/admin/inventory/branch-stock'),
          authFetch('/api/admin/suppliers'),
          authFetch('/api/admin/purchases'),
        ]);
        if (mRes.ok) setMovements((await mRes.json()).movements ?? []);
        if (bsRes.ok) setBranchStockRows((await bsRes.json()).branchStock ?? []);
        if (sRes.ok) setSuppliers((await sRes.json()).suppliers ?? []);
        if (poRes.ok) setPurchases((await poRes.json()).purchases ?? []);
      }
      if (section === 'customers' || section === 'reports') {
        const cRes = await authFetch('/api/admin/customers');
        if (cRes.ok) setCustomers((await cRes.json()).customers ?? []);
      }
      if (section === 'expenses' || section === 'reports') {
        const eRes = await authFetch('/api/admin/expenses');
        if (eRes.ok) setExpenses((await eRes.json()).expenses ?? []);
      }
      if (section === 'returns') {
        const rRes = await authFetch('/api/admin/returns');
        if (rRes.ok) setReturnsList((await rRes.json()).returns ?? []);
      }
      if (section === 'coupons') {
        const cpRes = await authFetch('/api/admin/coupons');
        if (cpRes.ok) setCoupons((await cpRes.json()).coupons ?? []);
      }
      if (section === 'employees') {
        const emRes = await authFetch('/api/admin/employees');
        if (emRes.ok) setEmployees((await emRes.json()).employees ?? []);
      }
      if (section === 'settings') {
        const stRes = await authFetch('/api/admin/settings');
        if (stRes.ok) {
          const stData = await stRes.json();
          setSettingsDraft(stData.settings ?? {});
          setTaxRates(stData.taxRates ?? []);
        }
        const uRes = await authFetch('/api/admin/users');
        if (uRes.ok) setUsersList((await uRes.json()).users ?? []);
      }
      if (section === 'audit') {
        const aRes = await authFetch('/api/admin/audit-logs');
        if (aRes.ok) setAuditLogs((await aRes.json()).logs ?? []);
      }
    } catch {
      populateDemoAdminData();
    }
  };

  useEffect(() => {
    loadSectionData();
  }, [section]);

  const allVariants = products.flatMap((p) =>
    p.variants.map((v) => ({ ...v, productName: p.name, productPrice: Number(v.priceOverride ?? p.discountPrice ?? p.price) }))
  );

  const navItems: Array<{ key: Section; label: string; icon: any }> = [
    { key: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { key: 'pos', label: 'POS Billing', icon: Calculator },
    { key: 'orders', label: 'Sales & Invoices', icon: Receipt },
    { key: 'payments', label: 'Payments Ledger', icon: CreditCard },
    { key: 'products', label: 'Products & Categories', icon: Package },
    { key: 'inventory', label: 'Inventory & Stock', icon: Boxes },
    { key: 'purchases', label: 'Purchases & Suppliers', icon: Truck },
    { key: 'customers', label: 'Customers & CRM', icon: Users },
    { key: 'expenses', label: 'Expenses & P&L', icon: Wallet },
    { key: 'returns', label: 'Returns & Refunds', icon: RotateCcw },
    { key: 'coupons', label: 'Offers & Coupons', icon: Tag },
    { key: 'marketing', label: 'CMS & Gift Cards', icon: Megaphone },
    { key: 'employees', label: 'Employees', icon: UserCog },
    { key: 'support', label: 'Support & Alerts', icon: MessageSquare },
    { key: 'reports', label: 'Reports & Export', icon: BarChart3 },
    { key: 'settings', label: 'Settings & Tax', icon: Settings },
    { key: 'audit', label: 'Audit Logs', icon: ShieldCheck },
  ];

  // Handlers
  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: newProd.name,
        slug: `${slugify(newProd.name)}-${Date.now().toString().slice(-3)}`,
        description: newProd.description,
        categoryId: Number(newProd.categoryId),
        sku: newProd.sku.toUpperCase(),
        barcode: newProd.barcode,
        hsnCode: newProd.hsnCode,
        fabric: newProd.fabric,
        price: Number(newProd.price),
        costPrice: Number(newProd.costPrice || 0),
        variants: [{ size: newProd.size, color: newProd.color, stockQty: Number(newProd.stockQty) }],
      }),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Failed to add product.');
    setNewProd({ ...newProd, name: '', sku: '', barcode: '', price: '', costPrice: '' });
    notify('Product added with variant & opening stock.');
    onRefreshStorefront();
    loadSectionData();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await authFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim(), slug: slugify(newCatName) }),
    });
    if (res.ok) {
      setNewCatName('');
      notify('Category created.');
      onRefreshStorefront();
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjForm.variantId) return;
    const res = await authFetch('/api/admin/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify({ ...adjForm, qtyDelta: Number(adjForm.qtyDelta) }),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Adjustment failed.');
    notify('Stock updated and logged.');
    onRefreshStorefront();
    loadSectionData();
  };

  const handleTransferStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify({ ...transferForm, quantity: Number(transferForm.quantity) }),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Transfer failed.');
    notify('Stock transferred between branches.');
    loadSectionData();
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/suppliers', { method: 'POST', body: JSON.stringify(newSup) });
    if (res.ok) {
      setNewSup({ name: '', phone: '', gstin: '', contactPerson: '' });
      notify('Supplier saved.');
      loadSectionData();
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/purchases', {
      method: 'POST',
      body: JSON.stringify({
        supplierId: Number(newPo.supplierId),
        invoiceDate: todayISO(),
        paidAmount: Number(newPo.paidAmount || 0),
        items: [{ variantId: Number(newPo.variantId), quantity: Number(newPo.quantity), unitCost: Number(newPo.unitCost), taxRate: Number(newPo.taxRate) }],
      }),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Purchase failed.');
    notify('Purchase received & inventory auto-updated.');
    onRefreshStorefront();
    loadSectionData();
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/expenses', {
      method: 'POST',
      body: JSON.stringify({ ...newExp, amount: Number(newExp.amount) }),
    });
    if (res.ok) {
      setNewExp({ category: 'MISCELLANEOUS', title: '', amount: '', expenseDate: todayISO(), paymentMethod: 'UPI', vendorName: '' });
      notify('Expense recorded.');
      loadSectionData();
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({ ...newCoupon, discountValue: Number(newCoupon.discountValue), minOrderAmount: Number(newCoupon.minOrderAmount) }),
    });
    if (res.ok) {
      setNewCoupon({ code: '', description: '', discountType: 'PERCENT', discountValue: '10', minOrderAmount: '2000', validFrom: todayISO(), validUntil: '2027-12-31' });
      notify('Coupon published.');
      onRefreshStorefront();
      loadSectionData();
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/employees', {
      method: 'POST',
      body: JSON.stringify({ ...newEmp, salaryMonthly: Number(newEmp.salaryMonthly), branchId: branches[0]?.id ?? null }),
    });
    if (res.ok) {
      setNewEmp({ fullName: '', phone: '', roleTitle: 'Sales Associate', salaryMonthly: '25000', joiningDate: todayISO() });
      notify('Employee added.');
      loadSectionData();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        boutiqueName: settingsDraft.boutiqueName,
        phone: settingsDraft.phone,
        email: settingsDraft.email,
        gstin: settingsDraft.gstin,
        invoicePrefix: settingsDraft.invoicePrefix,
        enableGstBilling: settingsDraft.enableGstBilling,
        shippingCharge: Number(settingsDraft.shippingCharge ?? 0),
        freeShippingAbove: Number(settingsDraft.freeShippingAbove ?? 0),
        termsText: settingsDraft.termsText,
      }),
    });
    if (res.ok) {
      notify('Store settings updated.');
      onRefreshStorefront();
    }
  };

  const handleAddTaxRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/tax-rates', {
      method: 'POST',
      body: JSON.stringify({ name: newTax.name, rate: Number(newTax.rate), hsnCode: newTax.hsnCode }),
    });
    if (res.ok) {
      setNewTax({ name: '', rate: '12', hsnCode: '6204' });
      notify('GST slab added.');
      loadSectionData();
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalOrder) return;
    const res = await authFetch(`/api/admin/orders/${payModalOrder.id}/payments`, {
      method: 'POST',
      body: JSON.stringify({ method: payMethod, amount: Number(payAmount) }),
    });
    if (res.ok) {
      setPayModalOrder(null);
      setPayAmount('');
      notify('Payment recorded.');
      loadSectionData();
    }
  };

  const handleAddVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVariant.productId) return;
    const res = await authFetch(`/api/admin/products/${newVariant.productId}/variants`, {
      method: 'POST',
      body: JSON.stringify({ size: newVariant.size, color: newVariant.color, stockQty: Number(newVariant.stockQty) }),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Could not add variant.');
    notify('Variant added.');
    onRefreshStorefront();
    loadSectionData();
  };

  const handleSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supPayModal) return;
    const res = await authFetch(`/api/admin/suppliers/${supPayModal.id}/payments`, {
      method: 'POST',
      body: JSON.stringify({ method: supPayMethod, amount: Number(supPayAmount) }),
    });
    if (res.ok) {
      setSupPayModal(null);
      setSupPayAmount('');
      notify('Supplier payable settled.');
      loadSectionData();
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/branches', {
      method: 'POST',
      body: JSON.stringify(newBranch),
    });
    const d = await res.json();
    if (!res.ok) return notify(d.error ?? 'Could not create branch.');
    setNewBranch({ code: '', name: '', address: '', city: '', state: 'Karnataka', phone: '' });
    notify('Boutique branch added.');
    onRefreshStorefront();
  };

  const filteredOrders = orders.filter((o) => {
    if (orderSourceFilter !== 'ALL' && o.source !== orderSourceFilter) return false;
    if (!orderSearch.trim()) return true;
    const q = orderSearch.toLowerCase();
    return (
      o.invoiceNumber.toLowerCase().includes(q) ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerNameSnapshot.toLowerCase().includes(q)
    );
  });

  const kpis = dash?.kpis;

  return (
    <div className="flex min-h-[calc(100vh-80px)] bg-[#F4F5F3] text-[#242A27] dark:bg-[#11100E] dark:text-[#F4F1EB]">
      {/* Enterprise Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#1C2822] bg-[#25352E] p-5 text-[#F4F5F3] md:flex">
        <div className="mb-6 border-b border-white/10 px-2 pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C4A36A]">Management Console</p>
          <p className="mt-1 truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="text-xs text-white/65">{user.role.replace('_', ' ')}</p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setSection(item.key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#C4A36A] text-[#242A27] font-semibold shadow-sm'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <button
          onClick={onBackToStore}
          className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-white/20 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
        >
          <ShoppingCart className="h-4 w-4" />
          View Storefront
        </button>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 overflow-x-hidden p-6">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#171614] px-4 py-2.5 text-xs font-medium text-[#FAF8F4] shadow-lg dark:bg-[#D9C5A0] dark:text-[#171614]">
            {toast}
          </div>
        )}

        {/* Mobile Section Selector */}
        <div className="mb-4 flex gap-2 overflow-x-auto md:hidden">
          {navItems.map((it) => (
            <button
              key={it.key}
              onClick={() => setSection(it.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
                section === it.key ? 'bg-[#171614] text-[#FAF8F4]' : 'bg-white border border-[#E6E0D6]'
              }`}
            >
              {it.label}
            </button>
          ))}
        </div>

        {/* OVERVIEW DASHBOARD */}
        {section === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-medium">Executive Overview</h1>
                <p className="text-xs text-[#656058]">Live metrics from centralized PostgreSQL sales, inventory &amp; expense ledgers</p>
              </div>
              <button
                onClick={() => setSection('pos')}
                className="flex items-center gap-2 rounded-lg bg-[#171614] px-4 py-2 text-xs font-semibold text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]"
              >
                <Calculator className="h-3.5 w-3.5" />
                Open POS Billing
              </button>
            </div>

            {kpis && (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: "Today's Sales", value: formatINR(kpis.todaySales), sub: 'Online + POS' },
                  { label: 'Total Revenue', value: formatINRCompact(kpis.totalSales), sub: `${kpis.totalOrders} active orders` },
                  { label: 'Gross Profit', value: formatINRCompact(kpis.grossProfit), sub: 'Net sales minus COGS' },
                  { label: 'Net Profit', value: formatINRCompact(kpis.netProfit), sub: `After ${formatINRCompact(kpis.totalExpenses)} expenses` },
                  { label: 'Inventory Value', value: formatINRCompact(kpis.inventoryValue), sub: `${kpis.totalProducts} active SKUs` },
                  { label: 'Pending Payments', value: formatINR(kpis.pendingPayments), sub: 'Partial / credit dues' },
                  { label: 'Low Stock Alerts', value: String(kpis.lowStockCount), sub: `${kpis.outOfStockCount} out of stock` },
                  { label: 'Customers (CRM)', value: String(kpis.totalCustomers), sub: `GST Collected: ${formatINRCompact(kpis.taxCollected)}` },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl border border-[#E6E0D6] bg-white p-4 dark:border-[#2C2924] dark:bg-[#171512]">
                    <p className="text-[11px] font-medium text-[#656058] dark:text-[#ADA599]">{card.label}</p>
                    <p className="mt-1.5 text-2xl font-semibold tabular-nums">{card.value}</p>
                    <p className="mt-1 text-[11px] text-[#8E877B]">{card.sub}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Charts */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512] lg:col-span-2">
                <h3 className="text-sm font-semibold">Sales Trend (Online vs In-Store POS)</h3>
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dash?.charts?.salesTrend ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D6" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: any) => formatINR(v)} />
                      <Area type="monotone" dataKey="sales" stroke="#B08D57" fill="#B08D57" fillOpacity={0.18} name="Total Sales" />
                      <Area type="monotone" dataKey="pos" stroke="#171614" fill="#171614" fillOpacity={0.08} name="POS" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Category Revenue Split</h3>
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dash?.charts?.categorySales ?? []}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {(dash?.charts?.categorySales ?? []).map((_: any, i: number) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: any) => formatINR(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Payment Method Breakdown</h3>
                <div className="mt-4 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dash?.charts?.paymentBreakdown ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D6" />
                      <XAxis dataKey="method" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: any) => formatINR(v)} />
                      <Bar dataKey="amount" fill="#171614" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Revenue, Profit vs Expenses</h3>
                <div className="mt-4 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[
                        { label: 'Revenue', amount: Number(kpis?.totalSales ?? 0) },
                        { label: 'Gross Profit', amount: Number(kpis?.grossProfit ?? 0) },
                        { label: 'Expenses', amount: Number(kpis?.totalExpenses ?? 0) },
                        { label: 'Net Profit', amount: Math.max(0, Number(kpis?.netProfit ?? 0)) },
                      ]}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D6" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: any) => formatINR(v)} />
                      <Bar dataKey="amount" fill="#B08D57" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Low Stock Attention</h3>
                <div className="mt-3 divide-y divide-[#EDE8DE] text-xs dark:divide-[#26231E]">
                  {(dash?.lowStockVariants ?? []).map((v: any) => (
                    <div key={v.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-medium">{v.productName}</p>
                        <p className="font-mono text-[10px] text-[#656058]">{v.sku} · {v.size} · {v.color}</p>
                      </div>
                      <span className="font-semibold tabular-nums text-[#A13E3F]">{v.stockQty} left</span>
                    </div>
                  ))}
                  {(dash?.lowStockVariants ?? []).length === 0 && (
                    <p className="py-6 text-center text-[#656058]">All variants are comfortably stocked.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* POS BILLING */}
        {section === 'pos' && (
          <PosTerminal
            products={products}
            categories={categories}
            settings={settings}
            branches={branches}
            onBillCompleted={(ord) => {
              onOpenInvoice(ord);
              loadSectionData();
            }}
            onRefreshData={() => {
              onRefreshStorefront();
              loadSectionData();
            }}
          />
        )}

        {/* ORDERS & INVOICES */}
        {section === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-3xl font-medium">Sales, Orders &amp; Invoices</h1>
              <div className="flex gap-2">
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search invoice, customer..."
                  className="rounded-lg border border-[#D7CFC1] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#191714]"
                />
                <select
                  value={orderSourceFilter}
                  onChange={(e) => setOrderSourceFilter(e.target.value)}
                  className="rounded-lg border border-[#D7CFC1] bg-white px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#191714]"
                >
                  <option value="ALL">All Channels</option>
                  <option value="POS">In-Store POS</option>
                  <option value="ONLINE">Online Store</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E0D6] bg-[#FAF8F4] dark:border-[#2C2924] dark:bg-[#1E1B17]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Invoice / Order</th>
                    <th className="px-4 py-3 font-semibold">Channel</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Payment</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                    <th className="px-4 py-3 text-right font-semibold">Balance</th>
                    <th className="px-4 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#1E1B17]/60">
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold">{o.invoiceNumber}</p>
                        <p className="text-[10px] text-[#656058]">{formatDate(o.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3">{o.source}</td>
                      <td className="px-4 py-3">{o.customerNameSnapshot}</td>
                      <td className="px-4 py-3">
                        <select
                          value={o.status}
                          onChange={async (e) => {
                            await authFetch(`/api/admin/orders/${o.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: e.target.value }),
                            });
                            loadSectionData();
                            onRefreshStorefront();
                          }}
                          className="rounded border border-[#D7CFC1] bg-transparent px-2 py-1 text-[11px] dark:border-[#34302A]"
                        >
                          {['PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">{o.paymentStatus} · {o.paymentMethod}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(o.grandTotal)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#A13E3F]">{formatINR(o.balanceDue)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button onClick={() => onOpenInvoice(o)} className="mr-2 font-medium underline underline-offset-2">
                          <FileText className="inline h-3.5 w-3.5 mr-0.5" />Invoice
                        </button>
                        {Number(o.balanceDue) > 0 && (
                          <button
                            onClick={() => {
                              setPayModalOrder(o);
                              setPayAmount(String(o.balanceDue));
                            }}
                            className="font-medium text-[#B08D57] underline"
                          >
                            Collect
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PAYMENTS LEDGER */}
        {section === 'payments' && <PaymentsLedgerPanel />}

        {/* PRODUCTS & CATEGORIES */}
        {section === 'products' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Products &amp; Categories</h1>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <form onSubmit={handleCreateProduct} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512] lg:col-span-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Plus className="h-4 w-4" /> Add New Product &amp; Initial Variant</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <input required value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} placeholder="Product Name" className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <select value={newProd.categoryId} onChange={(e) => setNewProd({ ...newProd, categoryId: Number(e.target.value) })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input required value={newProd.sku} onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })} placeholder="SKU (ZI-SR-901)" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs uppercase dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required value={newProd.barcode} onChange={(e) => setNewProd({ ...newProd, barcode: e.target.value })} placeholder="Barcode (890...)" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs font-mono dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input value={newProd.fabric} onChange={(e) => setNewProd({ ...newProd, fabric: e.target.value })} placeholder="Fabric" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required type="number" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} placeholder="MRP ₹" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input type="number" value={newProd.costPrice} onChange={(e) => setNewProd({ ...newProd, costPrice: e.target.value })} placeholder="Cost ₹" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input value={newProd.hsnCode} onChange={(e) => setNewProd({ ...newProd, hsnCode: e.target.value })} placeholder="HSN" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs font-mono dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required value={newProd.size} onChange={(e) => setNewProd({ ...newProd, size: e.target.value })} placeholder="Size (S/M/L)" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required value={newProd.color} onChange={(e) => setNewProd({ ...newProd, color: e.target.value })} placeholder="Colour" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required type="number" value={newProd.stockQty} onChange={(e) => setNewProd({ ...newProd, stockQty: e.target.value })} placeholder="Opening Qty" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                </div>
                <button type="submit" className="rounded-lg bg-[#171614] px-5 py-2 text-xs font-semibold text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Save Product</button>
              </form>

              <form onSubmit={handleCreateCategory} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Manage Categories ({categories.length})</h3>
                <div className="flex gap-2">
                  <input required value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New category name" className="flex-1 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <button type="submit" className="rounded bg-[#171614] px-3 py-2 text-xs text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Add</button>
                </div>
                <div className="divide-y divide-[#EDE8DE] text-xs dark:divide-[#26231E]">
                  {categories.map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-2">
                      <span>{c.name}</span>
                      <span className="font-mono text-[10px] text-[#656058]">{c.slug}</span>
                    </div>
                  ))}
                </div>
              </form>
            </div>

            {/* Add Variant to Existing Product */}
            <form onSubmit={handleAddVariant} className="grid grid-cols-2 gap-3 rounded-xl border border-[#E6E0D6] bg-white p-5 sm:grid-cols-5 dark:border-[#2C2924] dark:bg-[#171512]">
              <select required value={newVariant.productId} onChange={(e) => setNewVariant({ ...newVariant, productId: Number(e.target.value) })} className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                <option value={0}>Select product to add variant...</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
              </select>
              <input required value={newVariant.size} onChange={(e) => setNewVariant({ ...newVariant, size: e.target.value })} placeholder="Size" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required value={newVariant.color} onChange={(e) => setNewVariant({ ...newVariant, color: e.target.value })} placeholder="Colour" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <div className="flex gap-2">
                <input required type="number" min={0} value={newVariant.stockQty} onChange={(e) => setNewVariant({ ...newVariant, stockQty: e.target.value })} placeholder="Qty" className="w-20 rounded border border-[#D7CFC1] px-2 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <button type="submit" className="flex-1 rounded bg-[#171614] px-3 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">+ Variant</button>
              </div>
            </form>

            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E0D6] bg-[#FAF8F4] dark:border-[#2C2924] dark:bg-[#1E1B17]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Product</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Variant / SKU</th>
                    <th className="px-4 py-3 text-right font-semibold">MRP</th>
                    <th className="px-4 py-3 text-right font-semibold">Stock</th>
                    <th className="px-4 py-3 text-right font-semibold">Barcode / QR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {allVariants.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-2.5 font-medium">{v.productName}</td>
                      <td className="px-4 py-2.5 text-[#656058]">{products.find((p) => p.id === v.productId)?.categoryName}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{v.size} · {v.color} · {v.sku}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(v.productPrice)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{v.stockQty}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          onClick={() => setQrItem({ name: v.productName, sku: v.sku, barcode: v.barcode, size: v.size, color: v.color, price: v.productPrice })}
                          className="inline-flex items-center gap-1 font-medium text-[#B08D57] underline"
                        >
                          <QrCode className="h-3.5 w-3.5" /> Tag
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* INVENTORY & BRANCH TRANSFERS */}
        {section === 'inventory' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Inventory, Adjustments &amp; Transfers</h1>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <form onSubmit={handleAdjustStock} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Stock Adjustment / Damaged Log</h3>
                <select required value={adjForm.variantId} onChange={(e) => setAdjForm({ ...adjForm, variantId: Number(e.target.value) })} className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                  <option value={0}>Select product variant...</option>
                  {allVariants.map((v) => <option key={v.id} value={v.id}>{v.productName} ({v.size}/{v.color}) — Qty {v.stockQty}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <select value={adjForm.movementType} onChange={(e) => setAdjForm({ ...adjForm, movementType: e.target.value })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    <option value="ADJUSTMENT">Manual Adjustment</option>
                    <option value="DAMAGED">Damaged Write-Off</option>
                    <option value="PURCHASE_IN">Direct Stock In</option>
                  </select>
                  <input required type="number" value={adjForm.qtyDelta} onChange={(e) => setAdjForm({ ...adjForm, qtyDelta: e.target.value })} placeholder="+/- Qty" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                </div>
                <input required value={adjForm.notes} onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })} placeholder="Reason / Audit Note" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Apply Adjustment</button>
              </form>

              <form onSubmit={handleTransferStock} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold"><ArrowLeftRight className="h-4 w-4" /> Inter-Branch Transfer</h3>
                <div className="grid grid-cols-2 gap-3">
                  <select value={transferForm.fromBranchId} onChange={(e) => setTransferForm({ ...transferForm, fromBranchId: Number(e.target.value) })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    {branches.map((b) => <option key={b.id} value={b.id}>From: {b.name}</option>)}
                  </select>
                  <select value={transferForm.toBranchId} onChange={(e) => setTransferForm({ ...transferForm, toBranchId: Number(e.target.value) })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    {branches.map((b) => <option key={b.id} value={b.id}>To: {b.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <select required value={transferForm.variantId} onChange={(e) => setTransferForm({ ...transferForm, variantId: Number(e.target.value) })} className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    <option value={0}>Select variant...</option>
                    {allVariants.map((v) => <option key={v.id} value={v.id}>{v.sku} — {v.productName}</option>)}
                  </select>
                  <input required type="number" min={1} value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                </div>
                <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Transfer Stock</button>
              </form>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <div className="border-b border-[#E6E0D6] px-4 py-3 text-sm font-semibold dark:border-[#2C2924]">Stock Movement Ledger</div>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1E1B17]">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Product / SKU</th>
                    <th className="px-4 py-2.5 text-right">Delta</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                    <th className="px-4 py-2.5">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {movements.slice(0, 30).map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2 text-[#656058]">{formatDateTime(m.createdAt)}</td>
                      <td className="px-4 py-2 font-medium">{m.movementType}</td>
                      <td className="px-4 py-2">{m.productName} <span className="font-mono text-[10px] text-[#656058]">({m.sku})</span></td>
                      <td className={`px-4 py-2 text-right font-semibold tabular-nums ${m.qtyDelta >= 0 ? 'text-[#2F6F4E]' : 'text-[#A13E3F]'}`}>{m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{m.balanceAfter}</td>
                      <td className="px-4 py-2 text-[#656058]">{m.referenceId ?? m.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {branchStockRows.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
                <div className="border-b border-[#E6E0D6] px-4 py-3 text-sm font-semibold dark:border-[#2C2924]">Branch-Wise Stock Snapshot</div>
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                    {branchStockRows.slice(0, 20).map((bs) => (
                      <tr key={bs.id}>
                        <td className="px-4 py-2 font-medium">{bs.branchName}</td>
                        <td className="px-4 py-2">{bs.productName} ({bs.size}/{bs.color})</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">{bs.stockQty} units</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* PURCHASES & SUPPLIERS */}
        {section === 'purchases' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Purchases &amp; Suppliers</h1>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <form onSubmit={handleCreateSupplier} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Add Supplier</h3>
                <div className="grid grid-cols-2 gap-3">
                  <input required value={newSup.name} onChange={(e) => setNewSup({ ...newSup, name: e.target.value })} placeholder="Supplier / Loom Name" className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required value={newSup.phone} onChange={(e) => setNewSup({ ...newSup, phone: e.target.value })} placeholder="Phone" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input value={newSup.gstin} onChange={(e) => setNewSup({ ...newSup, gstin: e.target.value })} placeholder="GSTIN" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs uppercase dark:border-[#34302A] dark:bg-[#1F1C18]" />
                </div>
                <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Save Supplier</button>
              </form>

              <form onSubmit={handleCreatePurchase} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Receive Purchase Order (Auto-Restocks)</h3>
                <div className="grid grid-cols-2 gap-3">
                  <select required value={newPo.supplierId} onChange={(e) => setNewPo({ ...newPo, supplierId: Number(e.target.value) })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    <option value={0}>Select Supplier...</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <select required value={newPo.variantId} onChange={(e) => setNewPo({ ...newPo, variantId: Number(e.target.value) })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                    <option value={0}>Select Variant...</option>
                    {allVariants.map((v) => <option key={v.id} value={v.id}>{v.sku} — {v.productName}</option>)}
                  </select>
                  <input required type="number" min={1} value={newPo.quantity} onChange={(e) => setNewPo({ ...newPo, quantity: e.target.value })} placeholder="Qty" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required type="number" value={newPo.unitCost} onChange={(e) => setNewPo({ ...newPo, unitCost: e.target.value })} placeholder="Unit Cost ₹" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                </div>
                <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Receive Stock &amp; Log PO</button>
              </form>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="mb-3 text-sm font-semibold">Suppliers &amp; Payable Balances</h3>
                <div className="divide-y divide-[#EDE8DE] text-xs dark:divide-[#26231E]">
                  {suppliers.map((s) => (
                    <div key={s.id} className="flex items-center justify-between py-2.5">
                      <div><p className="font-medium">{s.name}</p><p className="text-[10px] text-[#656058]">{s.phone} · {s.gstin ?? 'Unregistered'}</p></div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums text-[#A13E3F]">{formatINR(s.currentBalance)}</p>
                        {Number(s.currentBalance) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSupPayModal(s);
                              setSupPayAmount(String(s.currentBalance));
                            }}
                            className="text-[11px] font-medium text-[#B08D57] underline"
                          >
                            Settle Payable
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="mb-3 text-sm font-semibold">Recent Purchases</h3>
                <div className="divide-y divide-[#EDE8DE] text-xs dark:divide-[#26231E]">
                  {purchases.map((po) => (
                    <div key={po.id} className="flex justify-between py-2.5">
                      <div><p className="font-mono font-semibold">{po.purchaseNumber} · {po.supplierName}</p><p className="text-[10px] text-[#656058]">{po.invoiceDate} · Due: {formatINR(po.balanceDue)}</p></div>
                      <span className="font-semibold tabular-nums">{formatINR(po.totalAmount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CUSTOMERS & CRM */}
        {section === 'customers' && (
          <div className="space-y-4">
            <h1 className="font-display text-3xl font-medium">Customer Relationship Management (CRM)</h1>
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E0D6] bg-[#FAF8F4] dark:border-[#2C2924] dark:bg-[#1E1B17]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Segment</th>
                    <th className="px-4 py-3 text-right font-semibold">Orders</th>
                    <th className="px-4 py-3 text-right font-semibold">Lifetime Value</th>
                    <th className="px-4 py-3 text-right font-semibold">Loyalty Pts</th>
                    <th className="px-4 py-3 font-semibold">City / Milestones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-[#FAF8F4]/70 dark:hover:bg-[#1E1B17]/60">
                      <td className="px-4 py-3">
                        <button onClick={() => setCrmCustomerId(c.id)} className="text-left font-medium text-[#171614] hover:text-[#B08D57] underline underline-offset-2 dark:text-[#F4F1EB]">
                          {c.name}
                        </button>
                        <p className="text-[10px] text-[#656058]">{c.phone} · {c.email ?? ''}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#B08D57]">{c.segment}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{c.totalOrders}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(c.totalSpent)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{c.loyaltyPoints}</td>
                      <td className="px-4 py-3 text-[#656058]">{c.city ?? '—'} {c.birthday ? `· Bday ${c.birthday}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* EXPENSES */}
        {section === 'expenses' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Expense Management</h1>
            <form onSubmit={handleCreateExpense} className="grid grid-cols-2 gap-3 rounded-xl border border-[#E6E0D6] bg-white p-5 sm:grid-cols-6 dark:border-[#2C2924] dark:bg-[#171512]">
              <select value={newExp.category} onChange={(e) => setNewExp({ ...newExp, category: e.target.value })} className="rounded border border-[#D7CFC1] px-2.5 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                {['RENT', 'ELECTRICITY', 'SALARIES', 'TRANSPORTATION', 'PACKAGING', 'MARKETING', 'INTERNET', 'MAINTENANCE', 'MISCELLANEOUS'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input required value={newExp.title} onChange={(e) => setNewExp({ ...newExp, title: e.target.value })} placeholder="Expense title" className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required type="number" value={newExp.amount} onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })} placeholder="Amount ₹" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required type="date" value={newExp.expenseDate} onChange={(e) => setNewExp({ ...newExp, expenseDate: e.target.value })} className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Log Expense</button>
            </form>
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1E1B17]">
                  <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Title</th><th className="px-4 py-3">Method</th><th className="px-4 py-3 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-2.5 text-[#656058]">{ex.expenseDate}</td>
                      <td className="px-4 py-2.5 font-medium">{ex.category}</td>
                      <td className="px-4 py-2.5">{ex.title}</td>
                      <td className="px-4 py-2.5 text-[#656058]">{ex.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatINR(ex.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* RETURNS */}
        {section === 'returns' && (
          <div className="space-y-4">
            <h1 className="font-display text-3xl font-medium">Returns, Exchanges &amp; Credit Notes</h1>
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1E1B17]">
                  <tr><th className="px-4 py-3">Return #</th><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {returnsList.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-[#656058]">No return requests yet.</td></tr>
                  ) : (
                    returnsList.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 font-mono font-semibold">{r.returnNumber} {r.creditNoteNumber ? `· ${r.creditNoteNumber}` : ''}</td>
                        <td className="px-4 py-3 font-mono">{r.invoiceNumber}</td>
                        <td className="px-4 py-3">{r.customerName}</td>
                        <td className="px-4 py-3 text-[#656058]">{r.reason}</td>
                        <td className="px-4 py-3 font-semibold text-[#B08D57]">{r.status}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {r.status !== 'COMPLETED' && (
                            <button
                              onClick={async () => {
                                await authFetch(`/api/admin/returns/${r.id}/process`, {
                                  method: 'POST',
                                  body: JSON.stringify({ status: 'COMPLETED', restockAction: 'RESTOCK' }),
                                });
                                notify('Return completed, credit note issued & stock restocked.');
                                loadSectionData();
                                onRefreshStorefront();
                              }}
                              className="font-medium text-[#2F6F4E] underline"
                            >
                              Approve &amp; Restock
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* COUPONS */}
        {section === 'coupons' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Offers, Discounts &amp; Coupons</h1>
            <form onSubmit={handleCreateCoupon} className="grid grid-cols-2 gap-3 rounded-xl border border-[#E6E0D6] bg-white p-5 sm:grid-cols-6 dark:border-[#2C2924] dark:bg-[#171512]">
              <input required value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })} placeholder="CODE" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs font-mono uppercase dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required value={newCoupon.description} onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })} placeholder="Offer description" className="col-span-2 rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <select value={newCoupon.discountType} onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })} className="rounded border border-[#D7CFC1] px-2 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
                <option value="PERCENT">% Off</option>
                <option value="FLAT">Flat ₹</option>
              </select>
              <input required type="number" value={newCoupon.discountValue} onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })} placeholder="Value" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Publish</button>
            </form>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {coupons.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                  <p className="font-mono text-base font-semibold text-[#B08D57]">{c.code}</p>
                  <p className="mt-1 text-xs">{c.description}</p>
                  <p className="mt-2 text-[11px] text-[#656058]">Used {c.usedCount} / {c.usageLimit} · Valid until {c.validUntil}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WEBSITE CMS, GIFT CARDS & MARKETING */}
        {section === 'marketing' && <MarketingCmsPanel notify={notify} />}

        {/* EMPLOYEES */}
        {section === 'employees' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Employees &amp; Attendance</h1>
            <form onSubmit={handleCreateEmployee} className="grid grid-cols-2 gap-3 rounded-xl border border-[#E6E0D6] bg-white p-5 sm:grid-cols-5 dark:border-[#2C2924] dark:bg-[#171512]">
              <input required value={newEmp.fullName} onChange={(e) => setNewEmp({ ...newEmp, fullName: e.target.value })} placeholder="Full Name" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required value={newEmp.phone} onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })} placeholder="Phone" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required value={newEmp.roleTitle} onChange={(e) => setNewEmp({ ...newEmp, roleTitle: e.target.value })} placeholder="Role Title" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <input required type="number" value={newEmp.salaryMonthly} onChange={(e) => setNewEmp({ ...newEmp, salaryMonthly: e.target.value })} placeholder="Monthly Salary ₹" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
              <button type="submit" className="rounded bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Add Staff</button>
            </form>
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1E1B17]">
                  <tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Shift</th><th className="px-4 py-3 text-right">Salary</th><th className="px-4 py-3 text-right">Attendance</th></tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {employees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="px-4 py-3"><p className="font-medium">{emp.fullName}</p><p className="font-mono text-[10px] text-[#656058]">{emp.employeeCode} · {emp.phone}</p></td>
                      <td className="px-4 py-3">{emp.roleTitle}</td>
                      <td className="px-4 py-3 text-[#656058]">{emp.shiftStart} – {emp.shiftEnd}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatINR(emp.salaryMonthly)}</td>
                      <td className="px-4 py-3 text-right">
                        <select
                          value={emp.attendanceStatus}
                          onChange={async (e) => {
                            await authFetch(`/api/admin/employees/${emp.id}/attendance`, {
                              method: 'PATCH',
                              body: JSON.stringify({ attendanceStatus: e.target.value }),
                            });
                            loadSectionData();
                          }}
                          className="rounded border border-[#D7CFC1] bg-transparent px-2 py-1 text-[11px] dark:border-[#34302A]"
                        >
                          <option value="PRESENT">PRESENT</option>
                          <option value="ON_LEAVE">ON_LEAVE</option>
                          <option value="ABSENT">ABSENT</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUPPORT TICKETS & NOTIFICATIONS */}
        {section === 'support' && <SupportNotificationsPanel notify={notify} />}

        {/* REPORTS & CSV EXPORTS */}
        {section === 'reports' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Business Reports &amp; GST Exports</h1>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  title: 'Sales & GST Tax Report',
                  desc: 'All invoices with CGST, SGST, IGST, taxable value & balance due.',
                  action: () =>
                    downloadCSV(
                      'zari-ivory-sales-gst-report',
                      ['Invoice', 'Order', 'Date', 'Source', 'Customer', 'PlaceOfSupply', 'Taxable', 'CGST', 'SGST', 'IGST', 'GrandTotal', 'Paid', 'Balance'],
                      orders.map((o) => [o.invoiceNumber, o.orderNumber, o.createdAt, o.source, o.customerNameSnapshot, o.placeOfSupply, o.taxableAmount, o.cgstAmount, o.sgstAmount, o.igstAmount, o.grandTotal, o.amountPaid, o.balanceDue])
                    ),
                },
                {
                  title: 'Inventory Valuation Report',
                  desc: 'Size/colour variant stock quantities, SKUs, barcodes & retail values.',
                  action: () =>
                    downloadCSV(
                      'zari-ivory-inventory',
                      ['Product', 'SKU', 'Barcode', 'Size', 'Color', 'StockQty', 'MRP'],
                      allVariants.map((v) => [v.productName, v.sku, v.barcode, v.size, v.color, v.stockQty, v.productPrice])
                    ),
                },
                {
                  title: 'Customer CRM Report',
                  desc: 'Customer spending, segments, order count & loyalty balances.',
                  action: () =>
                    downloadCSV(
                      'zari-ivory-customers',
                      ['Name', 'Phone', 'Email', 'Segment', 'Orders', 'TotalSpent', 'LoyaltyPoints'],
                      customers.map((c) => [c.name, c.phone, c.email, c.segment, c.totalOrders, c.totalSpent, c.loyaltyPoints])
                    ),
                },
                {
                  title: 'Expense Ledger Export',
                  desc: 'Itemized boutique operating expenses by category and date.',
                  action: () =>
                    downloadCSV(
                      'zari-ivory-expenses',
                      ['Date', 'Category', 'Title', 'Method', 'Vendor', 'Amount'],
                      expenses.map((e) => [e.expenseDate, e.category, e.title, e.paymentMethod, e.vendorName, e.amount])
                    ),
                },
                {
                  title: 'Profit & Loss Summary',
                  desc: 'Real revenue, COGS, gross profit, expenses & net profit snapshot.',
                  action: () =>
                    downloadCSV(
                      'zari-ivory-pnl-summary',
                      ['Metric', 'Amount_INR'],
                      [
                        ['Total Sales (Incl. GST)', kpis?.totalSales ?? 0],
                        ['GST Collected', kpis?.taxCollected ?? 0],
                        ['Gross Profit', kpis?.grossProfit ?? 0],
                        ['Total Operating Expenses', kpis?.totalExpenses ?? 0],
                        ['Net Profit', kpis?.netProfit ?? 0],
                      ]
                    ),
                },
                {
                  title: 'Low-Stock Reorder Report',
                  desc: 'Variants at or below minimum stock reorder thresholds.',
                  action: () =>
                    downloadCSV(
                      'zari-ivory-low-stock',
                      ['Product', 'SKU', 'Size', 'Color', 'CurrentStock', 'MinLevel'],
                      allVariants.filter((v) => v.stockQty <= v.minStockLevel).map((v) => [v.productName, v.sku, v.size, v.color, v.stockQty, v.minStockLevel])
                    ),
                },
              ].map((rep) => (
                <div key={rep.title} className="flex flex-col justify-between rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                  <div>
                    <h3 className="text-sm font-semibold">{rep.title}</h3>
                    <p className="mt-1.5 text-xs text-[#656058]">{rep.desc}</p>
                  </div>
                  <button
                    onClick={rep.action}
                    className="mt-4 flex items-center justify-center gap-1.5 rounded-lg border border-[#171614] py-2 text-xs font-medium hover:bg-[#171614] hover:text-[#FAF8F4] dark:border-[#D9C5A0]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CSV / Excel
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SETTINGS, TAX SLABS, BRANCHES & RBAC */}
        {section === 'settings' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-medium">Store Settings, Tax Slabs &amp; Users</h1>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={handleSaveSettings} className="space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Boutique &amp; Invoice Profile</h3>
                <input value={settingsDraft.boutiqueName ?? ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, boutiqueName: e.target.value })} placeholder="Boutique Name" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <div className="grid grid-cols-2 gap-3">
                  <input value={settingsDraft.gstin ?? ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, gstin: e.target.value })} placeholder="GSTIN" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs font-mono dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input value={settingsDraft.invoicePrefix ?? ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, invoicePrefix: e.target.value })} placeholder="Invoice Prefix" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs font-mono dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input value={settingsDraft.phone ?? ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, phone: e.target.value })} placeholder="Phone" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input value={settingsDraft.email ?? ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, email: e.target.value })} placeholder="Email" className="rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                </div>
                <textarea rows={2} value={settingsDraft.termsText ?? ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, termsText: e.target.value })} placeholder="Invoice Terms" className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <button type="submit" className="rounded bg-[#171614] px-5 py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Save Settings</button>
              </form>

              <div className="space-y-4 rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="text-sm font-semibold">Configurable GST Tax Slabs</h3>
                <form onSubmit={handleAddTaxRate} className="grid grid-cols-3 gap-2">
                  <input required value={newTax.name} onChange={(e) => setNewTax({ ...newTax, name: e.target.value })} placeholder="Label" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <input required type="number" step="0.5" value={newTax.rate} onChange={(e) => setNewTax({ ...newTax, rate: e.target.value })} placeholder="%" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                  <button type="submit" className="rounded bg-[#171614] px-3 py-1.5 text-xs text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Add Slab</button>
                </form>
                <div className="divide-y divide-[#EDE8DE] text-xs dark:divide-[#26231E]">
                  {taxRates.map((tr) => (
                    <div key={tr.id} className="flex justify-between py-2">
                      <span>{tr.name} <span className="font-mono text-[10px] text-[#656058]">HSN {tr.hsnCode}</span></span>
                      <span className="font-semibold tabular-nums">{tr.rate}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Branches Management */}
            <div className="rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
              <h3 className="mb-3 text-sm font-semibold">Boutique Branches ({branches.length})</h3>
              <form onSubmit={handleAddBranch} className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-6">
                <input required value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value.toUpperCase() })} placeholder="Code (MUM)" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 font-mono text-xs uppercase dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} placeholder="Branch Name" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} placeholder="Address" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newBranch.city} onChange={(e) => setNewBranch({ ...newBranch, city: e.target.value })} placeholder="City" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <input required value={newBranch.phone} onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })} placeholder="Phone" className="rounded border border-[#D7CFC1] px-2.5 py-1.5 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]" />
                <button type="submit" className="rounded bg-[#171614] px-3 py-1.5 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Add Branch</button>
              </form>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {branches.map((b) => (
                  <div key={b.id} className="rounded-lg border border-[#EDE8DE] p-3 text-xs dark:border-[#26231E]">
                    <p className="font-semibold">{b.name} <span className="font-mono text-[10px] text-[#B08D57]">({b.code})</span></p>
                    <p className="mt-0.5 text-[#656058]">{b.address}, {b.city} · {b.phone}</p>
                  </div>
                ))}
              </div>
            </div>

            {usersList.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white p-5 dark:border-[#2C2924] dark:bg-[#171512]">
                <h3 className="mb-3 text-sm font-semibold">User Access &amp; Role Management (RBAC)</h3>
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 font-medium">{u.fullName} · <span className="text-[#656058]">{u.email}</span></td>
                        <td className="py-2.5 text-right">
                          <select
                            value={u.role}
                            disabled={user.role !== 'SUPER_ADMIN'}
                            onChange={async (e) => {
                              await authFetch(`/api/admin/users/${u.id}/role`, {
                                method: 'PATCH',
                                body: JSON.stringify({ role: e.target.value }),
                              });
                              notify('User role updated.');
                              loadSectionData();
                            }}
                            className="rounded border border-[#D7CFC1] bg-transparent px-2 py-1 text-[11px] dark:border-[#34302A]"
                          >
                            {['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER', 'CASHIER', 'INVENTORY_STAFF', 'ACCOUNTANT', 'CUSTOMER'].map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* AUDIT LOGS */}
        {section === 'audit' && (
          <div className="space-y-4">
            <h1 className="font-display text-3xl font-medium">Financial &amp; Security Audit Trail</h1>
            <div className="overflow-x-auto rounded-xl border border-[#E6E0D6] bg-white dark:border-[#2C2924] dark:bg-[#171512]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] dark:bg-[#1E1B17]">
                  <tr><th className="px-4 py-3">Timestamp</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th></tr>
                </thead>
                <tbody className="divide-y divide-[#EDE8DE] dark:divide-[#26231E]">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 text-[#656058]">{formatDateTime(l.createdAt)}</td>
                      <td className="px-4 py-2.5">{l.actorEmail ?? 'system'}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] font-medium">{l.action}</td>
                      <td className="px-4 py-2.5 text-[#656058]">{l.entityType} #{l.entityId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Collect Partial Balance Modal */}
      {payModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form onSubmit={handleCollectPayment} className="w-full max-w-sm space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <h4 className="text-sm font-semibold">Collect Balance · {payModalOrder.invoiceNumber}</h4>
            <p className="text-xs text-[#656058]">Outstanding Due: {formatINR(payModalOrder.balanceDue)}</p>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CREDIT_CARD">Credit Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <input required type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs tabular-nums dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded bg-[#171614] py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Record Payment</button>
              <button type="button" onClick={() => setPayModalOrder(null)} className="rounded border border-[#D7CFC1] px-4 py-2 text-xs">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Supplier Payment Modal */}
      {supPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <form onSubmit={handleSupplierPayment} className="w-full max-w-sm space-y-3 rounded-xl border border-[#E6E0D6] bg-white p-5 shadow-2xl dark:border-[#2C2924] dark:bg-[#171512]">
            <h4 className="text-sm font-semibold">Settle Supplier Payable · {supPayModal.name}</h4>
            <p className="text-xs text-[#656058]">Outstanding Payable: {formatINR(supPayModal.currentBalance)}</p>
            <select value={supPayMethod} onChange={(e) => setSupPayMethod(e.target.value)} className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs dark:border-[#34302A] dark:bg-[#1F1C18]">
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CHEQUE">Cheque</option>
            </select>
            <input required type="number" step="0.01" min={1} value={supPayAmount} onChange={(e) => setSupPayAmount(e.target.value)} className="w-full rounded border border-[#D7CFC1] px-3 py-2 text-xs tabular-nums dark:border-[#34302A] dark:bg-[#1F1C18]" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 rounded bg-[#171614] py-2 text-xs font-medium text-[#FAF8F4] dark:bg-[#D9C5A0] dark:text-[#171614]">Pay Supplier</button>
              <button type="button" onClick={() => setSupPayModal(null)} className="rounded border border-[#D7CFC1] px-4 py-2 text-xs">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Customer CRM Drawer */}
      {crmCustomerId !== null && (
        <CustomerCrmDrawer
          customerId={crmCustomerId}
          onClose={() => setCrmCustomerId(null)}
          notify={notify}
        />
      )}

      {/* Printable Garment QR / Barcode Modal */}
      {qrItem && (
        <ProductQrModal
          productName={qrItem.name}
          sku={qrItem.sku}
          barcode={qrItem.barcode}
          size={qrItem.size}
          color={qrItem.color}
          price={qrItem.price}
          onClose={() => setQrItem(null)}
        />
      )}
    </div>
  );
}
