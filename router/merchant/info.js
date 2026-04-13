const router = new (require('koa-router'))();
const auth = require('../../config/auth.js');
const result = require('../../config/result.js');
const supabase = require('../../config/supabase.js');

/**
 * @route   POST /api/merchant/update-info
 * @desc    修改/新增店鋪信息 (參數校驗)
 */
// router/merchant/info.js 部分內容
router.post('/update-info', auth, async (ctx) => {
    const { shop_name, address, phone, opening_hours } = ctx.request.body;
    const user_id = ctx.state.user.id;

    // 執行 upsert (存在就更新，不存在就新增)
    const { data, error } = await supabase
        .from('merchant_info')
        .upsert({ 
            id: user_id, // 這是主鍵，用來判斷是哪個商家
            shop_name, 
            address, 
            phone, 
            opening_hours,
            updated_at: new Date()
        })
        .select();

    if (error) {
        console.error('Supabase 錯誤:', error); // 這行能幫你在終端機看到真正原因
        return new result(ctx, `更新失敗: ${error.message}`, 400).answer();
    }

    new result(ctx, '商家資訊更新成功', 200, data).answer();
});

/**
 * @route   GET /api/merchant/get-info
 * @desc    拉取商家信息數據
 */
router.get('/get-info', auth, async (ctx) => {
    const user_id = ctx.state.user.id;

    const { data, error } = await supabase
        .from('merchant_info')
        .select('*')
        .eq('id', user_id)
        .single();

    if (error && error.code !== 'PGRST116') throw error; // PGRST116 是查無資料，可忽略

    new result(ctx, '拉取商家資訊成功', 200, data || {});
});

module.exports = router.routes();