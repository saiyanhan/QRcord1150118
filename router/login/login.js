const router = new (require('koa-router'))();
const result = require('../../config/result.js');
const supabase = require('../../config/supabase.js');

// 1. 註冊商家帳號
router.post('/register', async (ctx) => {
    const { email, password } = ctx.request.body;
    if (!email || !password) {
        return new result(ctx, '請輸入完整的帳號與密碼', 400).answer();
    }

    const { data, error } = await supabase.auth.signUp({
        email: email,
        password: password,
        options: { data: { role: 'merchant' } }
    });

    if (error) {
        new result(ctx, error.message, 400).answer();
    } else {
        new result(ctx, '商家註冊成功，請至信箱驗證', 200, data).answer();
    }
});

// 2. 登錄功能 & 生成 Token 令牌 (新增在這裡)
router.post('/login', async (ctx) => {
    const { email, password } = ctx.request.body;

    // 呼叫 Supabase 進行身分驗證
    const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: password,
    });

    if (error) {
        // 登錄失敗 (帳密錯誤等)
        new result(ctx, '登入失敗：' + error.message, 400).answer();
    } else {
        // 登錄成功，回傳 session 中的 access_token (這就是 Token 令牌)
        new result(ctx, '登入成功', 200, {
            token: data.session.access_token, 
            user: data.user
        }).answer();
    }
});

module.exports = router.routes();