// config/auth.js (這是新建立的)
const supabase = require('./supabase.js');
const HttpError = require('./handle.js'); // 引入你那個繼承 Error 的 class

module.exports = async (ctx, next) => {
    // 1. 驗證 token 合法性 (上)：獲取 Header 中的令牌
    const authHeader = ctx.get('Authorization');
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        // 使用你原本 handle.js 裡的 class 報錯
        throw new HttpError('未提供令牌，請先登入', 401); 
    }

    // 2. 驗證 token 合法性 (下)：檢查 Supabase 身分
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
        throw new HttpError('令牌無效或已過期', 401);
    }

    // 3. 通過驗證，存入資訊
    ctx.state.user = user;
    await next();
};