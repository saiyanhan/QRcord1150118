const Koa = require('koa')
const app = new Koa()
const json = require('koa-json')
const bodyParser = require('koa-bodyparser')
const Router = require('koa-router') // 引入類別
const cors = require('koa2-cors')
const abnormal = require('./config/abnormal.js')

const router = new Router()


app.use(cors())
app.use(json())
app.use(bodyParser())
app.use(abnormal)

//異常處裡

/*
    router.get('/', async (ctx) => {
    ctx.body = { message: "Koa 伺服器啟動成功！" }
})
*/

//登入註冊
const login = require('./router/login/login.js')

//接口
router.use('/api',login)



//路由
app.use(router.routes()).use(router.allowedMethods())


//啟動端口3000
app.listen(3000);
console.log('成功~')