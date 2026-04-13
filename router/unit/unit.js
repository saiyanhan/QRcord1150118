const router = new (require('koa-router'))();
const auth = require('../../config/auth.js');
const result = require('../../config/result.js');
const supabase = require('../../config/supabase.js');

/**
 * @route   POST /api/unit/add
 * @desc    新增單位 (如：份、杯、個)
 */
router.post('/add', auth, async (ctx) => {
    try {
        const { name } = ctx.request.body;
        const merchant_id = ctx.state.user.id;

        if (!name) return new result(ctx, '請輸入單位名稱', 400).answer();

        const { data, error } = await supabase
            .from('units')
            .insert([{ name, merchant_id }])
            .select();

        if (error) return new result(ctx, error.message, 400).answer();
        new result(ctx, '單位新增成功', 200, data).answer();
    } catch (err) {
        ctx.throw(500, '伺服器錯誤');
    }
});

/**
 * @route   GET /api/unit/list
 * @desc    獲取該商家的單位列表 (供前端下拉選單使用)
 */
router.get('/list', auth, async (ctx) => {
    try {
        const merchant_id = ctx.state.user.id;
        const { data, error } = await supabase
            .from('units')
            .select('*')
            .eq('merchant_id', merchant_id)
            .order('id', { ascending: true });

        if (error) throw error;
        new result(ctx, '獲取單位成功', 200, data).answer();
    } catch (err) {
        ctx.throw(500, '伺服器錯誤');
    }
});

module.exports = router.routes();