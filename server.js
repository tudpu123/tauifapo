const express = require('express');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { db, loadDB, saveDB, generateId } = require('./database');

loadDB();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/platforms', (req, res) => {
  const platforms = db.platforms.filter(p => p.is_active === 1);
  res.json({ success: true, data: platforms });
});

app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  
  const existingUser = db.users.find(u => u.username === username);
  if (existingUser) {
    return res.json({ success: false, message: '用户名已存在' });
  }
  
  const newUser = {
    id: generateId(db.users),
    username,
    password,
    created_at: new Date().toISOString()
  };
  
  db.users.push(newUser);
  saveDB();
  
  res.json({ success: true, message: '注册成功', userId: newUser.id });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.users.find(u => u.username === username && u.password === password);
  
  if (user) {
    res.json({ success: true, message: '登录成功', user: { id: user.id, username: user.username } });
  } else {
    res.json({ success: false, message: '用户名或密码错误' });
  }
});

app.post('/api/order/create', (req, res) => {
  const { userId, platform, quantity } = req.body;
  const platformInfo = db.platforms.find(p => p.name === platform);
  
  if (!platformInfo) {
    return res.json({ success: false, message: '平台不存在' });
  }
  
  const price = platformInfo.price_per_sms * quantity;
  const orderNo = `ORD${Date.now()}${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
  
  const newOrder = {
    id: generateId(db.orders),
    order_no: orderNo,
    user_id: userId,
    platform,
    platform_name: platformInfo.display_name,
    quantity,
    price,
    status: 'pending',
    tx_hash: null,
    created_at: new Date().toISOString()
  };
  
  db.orders.push(newOrder);
  saveDB();
  
  res.json({ success: true, data: { orderId: newOrder.id, orderNo, price } });
});

app.post('/api/order/confirm', (req, res) => {
  const { orderNo, txHash } = req.body;
  
  const order = db.orders.find(o => o.order_no === orderNo);
  if (!order) {
    return res.json({ success: false, message: '订单不存在' });
  }
  
  const user = db.users.find(u => u.id === order.user_id);
  if (!user) {
    return res.json({ success: false, message: '用户不存在' });
  }
  
  order.status = 'completed';
  order.tx_hash = txHash;
  
  let userPlatform = db.user_platforms.find(up => up.user_id === order.user_id && up.platform === order.platform);
  
  if (userPlatform) {
    userPlatform.remaining += order.quantity;
    userPlatform.total += order.quantity;
  } else {
    db.user_platforms.push({
      id: generateId(db.user_platforms),
      user_id: order.user_id,
      platform: order.platform,
      platform_name: order.platform_name,
      total: order.quantity,
      remaining: order.quantity,
      created_at: new Date().toISOString()
    });
  }
  
  db.user_balance_log.push({
    id: generateId(db.user_balance_log),
    user_id: order.user_id,
    amount: order.quantity,
    platform: order.platform,
    type: 'order',
    description: `购买 ${order.platform_name} ${order.quantity} 条`,
    created_at: new Date().toISOString()
  });
  
  saveDB();
  
  res.json({ success: true, message: '支付确认成功' });
});

app.post('/api/sms/receive', (req, res) => {
  const { userId, platform } = req.body;
  
  const userPlatform = db.user_platforms.find(up => up.user_id === userId && up.platform === platform);
  
  if (!userPlatform) {
    return res.json({ success: false, message: '您还未购买该平台服务，请先购买' });
  }
  
  if (userPlatform.remaining < 1) {
    return res.json({ success: false, message: '该平台剩余次数不足，请重新购买' });
  }
  
  let userPhone = db.user_phones.find(up => up.user_id === userId && up.platform === platform);
  
  if (!userPhone) {
    const mockPhones = {
      'xiaohongshu': ['13800138001', '13900139002', '15000150003'],
      'douyin': ['13800138002', '13900139003', '15000150004'],
      'kuaishou': ['13800138003', '13900139004', '15000150005'],
      'wechat': ['13800138004', '13900139005', '15000150006'],
      'alipay': ['13800138005', '13900139006', '15000150007'],
      'momo': ['13800138006', '13900139007', '15000150008']
    };
    
    const phones = mockPhones[platform] || [];
    if (phones.length === 0) {
      return res.json({ success: false, message: '暂无可用号码' });
    }
    
    const phone = phones[Math.floor(Math.random() * phones.length)];
    
    db.user_phones.push({
      id: generateId(db.user_phones),
      user_id: userId,
      platform,
      platform_name: userPlatform.platform_name,
      phone: phone,
      created_at: new Date().toISOString()
    });
    
    userPhone = db.user_phones[db.user_phones.length - 1];
  }
  
  const mockCode = Math.floor(100000 + Math.random() * 900000).toString();
  
  userPlatform.remaining -= 1;
  
  db.sms_codes.push({
    id: generateId(db.sms_codes),
    user_id: userId,
    phone: userPhone.phone,
    platform,
    code: mockCode,
    created_at: new Date().toISOString()
  });
  
  saveDB();
  
  res.json({ 
    success: true, 
    data: { 
      phone: userPhone.phone,
      code: mockCode,
      remaining: userPlatform.remaining
    } 
  });
});

app.get('/api/user/phones/:userId', (req, res) => {
  const phones = db.user_phones.filter(up => up.user_id === parseInt(req.params.userId));
  res.json({ success: true, data: phones });
});

app.delete('/api/user/phones/:phoneId', (req, res) => {
  const phoneId = parseInt(req.params.phoneId);
  const index = db.user_phones.findIndex(up => up.id === phoneId);
  
  if (index === -1) {
    return res.json({ success: false, message: '号码不存在' });
  }
  
  db.user_phones.splice(index, 1);
  saveDB();
  
  res.json({ success: true, message: '号码已释放' });
});

app.get('/api/user/platforms/:userId', (req, res) => {
  const platforms = db.user_platforms.filter(up => up.user_id === parseInt(req.params.userId) && up.remaining > 0);
  res.json({ success: true, data: platforms });
});

app.get('/api/user/all-platforms/:userId', (req, res) => {
  const platforms = db.user_platforms.filter(up => up.user_id === parseInt(req.params.userId));
  res.json({ success: true, data: platforms });
});

app.get('/api/user/orders/:userId', (req, res) => {
  const orders = db.orders.filter(o => o.user_id === parseInt(req.params.userId)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.json({ success: true, data: orders });
});

app.get('/api/config', (req, res) => {
  res.json({
    usdtAddress: process.env.USDT_ADDRESS || 'TRxM3t8JYPvG3sJ7x4z5Z9K5sL8d2a4f6G7h8j9k0l',
    paymentQR: '/images/payment-qr.png'
  });
});

app.get('/api/admin/stats', (req, res) => {
  const totalRevenue = db.orders
    .filter(o => o.status === 'completed')
    .reduce((sum, o) => sum + (o.price || 0), 0);
  
  res.json({
    success: true,
    data: {
      users: db.users.length,
      orders: db.orders.length,
      revenue: totalRevenue,
      platforms: db.platforms.length,
      smsCodes: db.sms_codes.length,
      phones: db.user_phones.length
    }
  });
});

app.get('/api/admin/users', (req, res) => {
  const users = db.users.map(u => ({
    id: u.id,
    username: u.username,
    balance: u.balance || 0,
    created_at: u.created_at,
    is_active: u.is_active !== 0
  }));
  res.json({ success: true, data: users });
});

app.get('/api/admin/users/:id', (req, res) => {
  const user = db.users.find(u => u.id === parseInt(req.params.id));
  if (!user) {
    return res.json({ success: false, message: '用户不存在' });
  }
  res.json({ success: true, data: user });
});

app.post('/api/admin/users', (req, res) => {
  const { username, password, balance } = req.body;
  
  if (!username || !password) {
    return res.json({ success: false, message: '用户名和密码不能为空' });
  }
  
  if (db.users.find(u => u.username === username)) {
    return res.json({ success: false, message: '用户名已存在' });
  }
  
  const newUser = {
    id: generateId(db.users),
    username,
    password,
    balance: balance || 0,
    is_active: 1,
    created_at: new Date().toISOString()
  };
  
  db.users.push(newUser);
  saveDB();
  
  res.json({ success: true, message: '用户添加成功', data: newUser });
});

app.put('/api/admin/users/:id', (req, res) => {
  const user = db.users.find(u => u.id === parseInt(req.params.id));
  if (!user) {
    return res.json({ success: false, message: '用户不存在' });
  }
  
  const { username, password, balance, is_active } = req.body;
  
  if (username) user.username = username;
  if (password) user.password = password;
  if (balance !== undefined) user.balance = balance;
  if (is_active !== undefined) user.is_active = is_active;
  
  saveDB();
  res.json({ success: true, message: '用户更新成功' });
});

app.delete('/api/admin/users/:id', (req, res) => {
  const index = db.users.findIndex(u => u.id === parseInt(req.params.id));
  if (index === -1) {
    return res.json({ success: false, message: '用户不存在' });
  }
  
  db.users.splice(index, 1);
  saveDB();
  res.json({ success: true, message: '用户已删除' });
});

app.get('/api/admin/platforms', (req, res) => {
  res.json({ success: true, data: db.platforms });
});

app.get('/api/admin/platforms/:id', (req, res) => {
  const platform = db.platforms.find(p => p.id === parseInt(req.params.id));
  if (!platform) {
    return res.json({ success: false, message: '平台不存在' });
  }
  res.json({ success: true, data: platform });
});

app.post('/api/admin/platforms', (req, res) => {
  const { name, display_name, icon, price_per_sms } = req.body;
  
  if (!name || !display_name || !price_per_sms) {
    return res.json({ success: false, message: '缺少必要参数' });
  }
  
  const newPlatform = {
    id: generateId(db.platforms),
    name,
    display_name,
    icon: icon || '📱',
    price_per_sms: parseFloat(price_per_sms),
    is_active: 1
  };
  
  db.platforms.push(newPlatform);
  saveDB();
  
  res.json({ success: true, message: '平台添加成功', data: newPlatform });
});

app.put('/api/admin/platforms/:id', (req, res) => {
  const platform = db.platforms.find(p => p.id === parseInt(req.params.id));
  if (!platform) {
    return res.json({ success: false, message: '平台不存在' });
  }
  
  const { display_name, icon, price_per_sms, is_active } = req.body;
  
  if (display_name) platform.display_name = display_name;
  if (icon !== undefined) platform.icon = icon;
  if (price_per_sms !== undefined) platform.price_per_sms = parseFloat(price_per_sms);
  if (is_active !== undefined) platform.is_active = is_active;
  
  saveDB();
  res.json({ success: true, message: '平台更新成功' });
});

app.delete('/api/admin/platforms/:id', (req, res) => {
  const index = db.platforms.findIndex(p => p.id === parseInt(req.params.id));
  if (index === -1) {
    return res.json({ success: false, message: '平台不存在' });
  }
  
  db.platforms.splice(index, 1);
  saveDB();
  res.json({ success: true, message: '平台已删除' });
});

app.get('/api/admin/orders', (req, res) => {
  const orders = db.orders.map(o => ({
    id: o.id,
    order_no: o.order_no,
    user_id: o.user_id,
    platform: o.platform,
    platform_name: o.platform_name,
    quantity: o.quantity,
    amount: o.price,
    status: o.status,
    created_at: o.created_at
  })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  
  res.json({ success: true, data: orders });
});

app.delete('/api/admin/orders/:orderNo', (req, res) => {
  const index = db.orders.findIndex(o => o.order_no === req.params.orderNo);
  if (index === -1) {
    return res.json({ success: false, message: '订单不存在' });
  }
  
  db.orders.splice(index, 1);
  saveDB();
  res.json({ success: true, message: '订单已删除' });
});

app.get('/api/admin/user-platforms', (req, res) => {
  const platforms = db.user_platforms.map(p => ({
    id: p.id,
    user_id: p.user_id,
    platform: p.platform,
    platform_name: p.platform_name,
    remaining: p.remaining,
    total: p.total,
    created_at: p.created_at
  })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  
  res.json({ success: true, data: platforms });
});

app.delete('/api/admin/user-platforms/:id', (req, res) => {
  const index = db.user_platforms.findIndex(p => p.id === parseInt(req.params.id));
  if (index === -1) {
    return res.json({ success: false, message: '权限不存在' });
  }
  
  db.user_platforms.splice(index, 1);
  saveDB();
  res.json({ success: true, message: '权限已删除' });
});

app.post('/api/admin/user-platforms/:id/add', (req, res) => {
  const platform = db.user_platforms.find(p => p.id === parseInt(req.params.id));
  if (!platform) {
    return res.json({ success: false, message: '权限不存在' });
  }
  
  const { amount } = req.body;
  platform.remaining += amount || 10;
  platform.total += amount || 10;
  
  saveDB();
  res.json({ success: true, message: '已添加次数' });
});

app.get('/api/admin/phones', (req, res) => {
  const phones = db.user_phones.map(p => ({
    id: p.id,
    user_id: p.user_id,
    platform: p.platform,
    platform_name: p.platform_name,
    phone: p.phone,
    created_at: p.created_at
  })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  
  res.json({ success: true, data: phones });
});

app.delete('/api/admin/phones/:id', (req, res) => {
  const index = db.user_phones.findIndex(p => p.id === parseInt(req.params.id));
  if (index === -1) {
    return res.json({ success: false, message: '号码不存在' });
  }
  
  db.user_phones.splice(index, 1);
  saveDB();
  res.json({ success: true, message: '号码已释放' });
});

app.post('/api/admin/phones/clear', (req, res) => {
  db.user_phones = [];
  saveDB();
  res.json({ success: true, message: '所有号码已清空' });
});

app.get('/api/admin/sms-logs', (req, res) => {
  const logs = db.sms_codes.map(s => ({
    id: s.id,
    user_id: s.user_id,
    platform: s.platform,
    platform_name: s.platform_name || db.platforms.find(p => p.name === s.platform)?.display_name || s.platform,
    code: s.code,
    used: s.used || false,
    created_at: s.created_at
  })).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  
  res.json({ success: true, data: logs });
});

app.get('/api/admin/database', (req, res) => {
  res.json({ success: true, data: db });
});

app.post('/api/admin/database/restore', (req, res) => {
  const { data } = req.body;
  
  if (!data || typeof data !== 'object') {
    return res.json({ success: false, message: '无效的备份数据' });
  }
  
  db.users = data.users || [];
  db.orders = data.orders || [];
  db.sms_codes = data.sms_codes || [];
  db.platforms = data.platforms || db.platforms;
  db.user_platforms = data.user_platforms || [];
  db.user_balance_log = data.user_balance_log || [];
  db.user_phones = data.user_phones || [];
  
  saveDB();
  res.json({ success: true, message: '数据库已恢复' });
});

app.listen(PORT, () => {
  console.log(`接码平台已启动: http://localhost:${PORT}`);
  console.log(`管理后台: http://localhost:${PORT}/admin.html`);
});
