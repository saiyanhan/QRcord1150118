const router = new (require('koa-router'))();
const auth = require('../../config/auth.js');
const result = require('../../config/result.js');
const supabase = require('../../config/supabase.js');

/**
 * @route   POST /api/merchant/update-info
 * @desc    修改/新增店鋪信息 (參數校驗)
 */
router.post('/update-info', auth, async (ctx) => {
    const { shop_name, address, phone, opening_hours } = ctx.request.body;
    const user_id = ctx.state.user.id;

    // 執行 upsert (存在就更新，不存在就新增)
    const { data, error } = await supabase
        .from('merchant_info')
        .upsert({
            id: user_id,
            shop_name,
            address,
            phone,
            opening_hours,
            updated_at: new Date(),
        })
        .select();

    if (error) {
        console.error('Supabase 錯誤:', error);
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

    if (error && error.code !== 'PGRST116') throw error;

    new result(ctx, '拉取商家資訊成功', 200, data || {}).answer();
});

/**
 * @route   GET /api/merchant/shop-info
 * @desc    公開讀取橫幅與公告設定（支援多餐廳 ?shop=meowzi）
 */
router.get('/shop-info', async (ctx) => {
    const slug = ctx.query.shop || 'meowzi';

    const { data, error } = await supabase
        .from('shop_settings')
        .select('slug, title, titleColor, titleSize, banner_url, messages')
        .eq('slug', slug)
        .single();

    if (error && error.code !== 'PGRST116') {
        console.error('Supabase 錯誤:', error);
        return new result(ctx, `讀取失敗: ${error.message}`, 500).answer();
    }

    new result(ctx, '讀取橫幅設定成功', 200, data || {}).answer();
});

/**
 * @route   POST /api/merchant/shop-info
 * @desc    後台更新橫幅與公告設定（需登入）
 */
router.post('/shop-info', auth, async (ctx) => {
    const {
        slug = 'meowzi',
        title,
        titleColor,
        titleSize,
        banner_url,
        messages
    } = ctx.request.body;

    const { data, error } = await supabase
        .from('shop_settings')
        .upsert(
            {
                slug,
                title: title ?? '',
                titleColor: titleColor || '#ffffff',
                titleSize: Number(titleSize) || 32,
                banner_url: banner_url ?? '',
                messages: Array.isArray(messages) ? messages : [],
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'slug' }
        )
        .select()
        .single();

    if (error) {
        console.error('Supabase 錯誤:', error);
        return new result(ctx, `儲存失敗: ${error.message}`, 400).answer();
    }

    new result(ctx, '橫幅設定已儲存', 200, data).answer();
});

module.exports = router.routes();