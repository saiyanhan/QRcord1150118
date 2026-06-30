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

    // 新類目排在最後面：先抓目前最大 sort_order
    const { data: existing } = await supabase
        .from('categories')
        .select('sort_order')
        .eq('merchant_id', merchant_id)
        .order('sort_order', { ascending: false })
        .limit(1);

    const nextOrder = existing && existing.length > 0 ? (existing[0].sort_order ?? 0) + 1 : 0;

    const { data, error } = await supabase
        .from('categories')
        .insert([{ name, merchant_id, sort_order: nextOrder }])
        .select();

    if (error) throw error;
    new result(ctx, '類目新增成功', 200, data).answer();
});

/**
 * @route   GET /api/category/list
 * @desc    獲取該商家的所有類目（依自訂排序）
 */
router.get('/list', auth, async (ctx) => {
    const merchant_id = ctx.state.user.id;

    const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('merchant_id', merchant_id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

    if (error) throw error;
    new result(ctx, '獲取類目成功', 200, data).answer();
});

/**
 * @route   POST /api/category/reorder
 * @desc    更新分類顯示順序
 * @body    { order: [categoryId1, categoryId2, ...] } 依陣列順序設定 sort_order
 */
router.post('/reorder', auth, async (ctx) => {
    const { order } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!Array.isArray(order) || order.length === 0) {
        return new result(ctx, '排序資料錯誤', 400).answer();
    }

    try {
        const updates = order.map((id, index) =>
            supabase
                .from('categories')
                .update({ sort_order: index })
                .eq('id', id)
                .eq('merchant_id', merchant_id)
        );
        await Promise.all(updates);
        new result(ctx, '分類排序已更新', 200).answer();
    } catch (err) {
        new result(ctx, '排序更新失敗', 400).answer();
    }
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