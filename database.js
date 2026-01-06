const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'database.json');

let db = {
  users: [],
  orders: [],
  sms_codes: [],
  platforms: [
    { id: 1, name: 'xiaohongshu', display_name: '小红书', price_per_sms: 0.5, icon: '📕', is_active: 1 },
    { id: 2, name: 'douyin', display_name: '抖音', price_per_sms: 0.3, icon: '🎵', is_active: 1 },
    { id: 3, name: 'kuaishou', display_name: '快手', price_per_sms: 0.3, icon: '📱', is_active: 1 },
    { id: 4, name: 'wechat', display_name: '微信', price_per_sms: 0.4, icon: '💬', is_active: 1 },
    { id: 5, name: 'alipay', display_name: '支付宝', price_per_sms: 0.4, icon: '💰', is_active: 1 },
    { id: 6, name: 'momo', display_name: '陌陌', price_per_sms: 0.35, icon: '👥', is_active: 1 }
  ],
  user_platforms: [],
  user_balance_log: [],
  user_phones: []
};

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf8');
      const loadedDB = JSON.parse(data);
      db = {
        users: loadedDB.users || [],
        orders: loadedDB.orders || [],
        sms_codes: loadedDB.sms_codes || [],
        platforms: loadedDB.platforms || [
          { id: 1, name: 'xiaohongshu', display_name: '小红书', price_per_sms: 0.5, icon: '📕', is_active: 1 },
          { id: 2, name: 'douyin', display_name: '抖音', price_per_sms: 0.3, icon: '🎵', is_active: 1 },
          { id: 3, name: 'kuaishou', display_name: '快手', price_per_sms: 0.3, icon: '📱', is_active: 1 },
          { id: 4, name: 'wechat', display_name: '微信', price_per_sms: 0.4, icon: '💬', is_active: 1 },
          { id: 5, name: 'alipay', display_name: '支付宝', price_per_sms: 0.4, icon: '💰', is_active: 1 },
          { id: 6, name: 'momo', display_name: '陌陌', price_per_sms: 0.35, icon: '👥', is_active: 1 }
        ],
        user_platforms: loadedDB.user_platforms || [],
        user_balance_log: loadedDB.user_balance_log || [],
        user_phones: loadedDB.user_phones || []
      };
    }
  } catch (err) {
    console.log('初始化新数据库');
  }
}

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function generateId(collection) {
  const ids = collection.map(item => item.id || 0);
  return ids.length > 0 ? Math.max(...ids) + 1 : 1;
}

module.exports = {
  db,
  loadDB,
  saveDB,
  generateId
};
