const Koa = require('koa');
const app = new Koa();
const json = require('koa-json');
const bodyParser = require('koa-bodyparser');
const Router = require('koa-router');
const cors = require('koa2-cors'); 

// 引入自定義中間件與路由
const abnormal = require('./config/abnormal.js');
const merchant = require('./router/merchant/info.js');
const category = require('./router/category/category.js');
const unit = require('./router/unit/unit.js');
const login = require('./router/login/login.js');
const dish = require('./router/dish/dish.js');
const order = require('./router/order/order.js');

const router = new Router();

// --- 中間件設定 ---

// 1. 處理跨域
app.use(cors({
    origin: '*', 
    exposeHeaders: ['Authorization'],
    maxAge: 5,
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Accept'],
}));

// 2. 解析 JSON 與 Body
app.use(json());
app.use(bodyParser());

// 3. 異常處理中間件
app.use(abnormal);

// --- 路由設定 ---

router.use('/api', login);
router.use('/api/product', dish);
router.use('/api/order', order);
router.use('/api/merchant', merchant);
router.use('/api/category', category);
router.use('/api/unit', unit);

app.use(router.routes()).use(router.allowedMethods());

// --- 啟動伺服器 ---

const PORT = 3000;
const HOST = '0.0.0.0'; // 👈 關鍵：必須設為 0.0.0.0，iPhone 15 才連得進來

app.listen(PORT, HOST, () => {
    console.log(`====================================`);
    console.log(`🚀 喵子食堂後端啟動成功 (熱點模式)！`);
    console.log(`💻 電腦端測試: http://localhost:${PORT}`);
    console.log(`📱 iPhone 15 API: http://172.20.10.6:${PORT}/api/product/public-dishes`);
    console.log(`====================================`);
});