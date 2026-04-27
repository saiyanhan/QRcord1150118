const router = new (require('koa-router'))();
const auth = require('../../config/auth.js');
const result = require('../../config/result.js');
const supabase = require('../../config/supabase.js');

/**
 * @route   POST /api/category/add
 * @desc    新增菜品類目
 */
router.post('/add', auth, async (ctx) => {
    const { name } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!name) return new result(ctx, '請輸入類目名稱', 400).answer();

    const { data, error } = await supabase
        .from('categories')
        .insert([{ name, merchant_id }])
        .select();

    if (error) throw error;
    new result(ctx, '類目新增成功', 200, data).answer();
});

/**
 * @route   GET /api/category/list
 * @desc    獲取該商家的所有類目
 */
router.get('/list', auth, async (ctx) => {
    const merchant_id = ctx.state.user.id;

    const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('merchant_id', merchant_id)
        .order('created_at', { ascending: true });

    if (error) throw error;
    new result(ctx, '獲取類目成功', 200, data).answer();
});

/**
 * @route   DELETE /api/category/delete
 * @desc    刪除類目
 */
router.delete('/delete', auth, async (ctx) => {
    const { id } = ctx.query; // 從 URL 參數拿到類目 ID

    const { error } = await supabase
        .from('categories')
        .delete()
        .eq('id', id);

    if (error) throw error;
    new result(ctx, '類目刪除成功', 200).answer();
});

module.exports = router.routes();