const router = new (require('koa-router'))();
const auth = require('../../config/auth.js');
const result = require('../../config/result.js');
const supabase = require('../../config/supabase.js');
const multer = require('multer');

// =======================
// Multer 設定（圖片上傳）
// =======================
const upload = multer({ 
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

/**
 * ============================
 * 🔐 商家後台 API（需要登入）
 * ============================
 */

// 上傳餐點圖片
router.post('/upload-image', auth, async (ctx) => {
    try {
        const uploadSingle = upload.single('file');

        await new Promise((resolve, reject) => {
            uploadSingle(ctx.req, ctx.res, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        const file = ctx.req.file;
        const merchant_id = ctx.state.user.id;

        if (!file) {
            return new result(ctx, '找不到檔案，請檢查 Key 是否為 file', 400).answer();
        }

        const fileExt = file.originalname.split('.').pop();
        const fileName = `${merchant_id}-${Date.now()}.${fileExt}`;

        const { error } = await supabase.storage
            .from('dish-images')
            .upload(fileName, file.buffer, {
                contentType: file.mimetype,
                upsert: false
            });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
            .from('dish-images')
            .getPublicUrl(fileName);

        new result(ctx, '圖片上傳成功', 200, { image_url: publicUrl }).answer();

    } catch (err) {
        new result(ctx, `上傳失敗：${err.message}`, 500).answer();
    }
});

// ✅ 新增餐點（加上 options 與 is_available 欄位，並排在該分類最後面）
router.post('/upload-dish', auth, async (ctx) => {
    const { name, price, category_id, unit, note, image_url, options, is_available } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!name || !price || !category_id) {
        return new result(ctx, '請填寫必要欄位', 400).answer();
    }

    // 查詢分類名稱
    const { data: catData, error: catError } = await supabase
        .from('categories')
        .select('name')
        .eq('id', category_id)
        .single();

    if (catError) return new result(ctx, '找不到對應分類', 400).answer();

    // 新餐點排在該分類最後面：抓目前該分類最大 sort_order
    const { data: existingDishes } = await supabase
        .from('dishes')
        .select('sort_order')
        .eq('category_id', category_id)
        .order('sort_order', { ascending: false })
        .limit(1);

    const nextOrder = existingDishes && existingDishes.length > 0 ? (existingDishes[0].sort_order ?? 0) + 1 : 0;

    const { data, error } = await supabase
        .from('dishes')
        .insert([{
            name,
            price: Number(price),
            category_id,
            category: catData.name,   // ✅ 同步寫入 category 文字欄
            unit: unit || '份',
            note: note || '',
            image_url: image_url || '',
            merchant_id,
            options: options || [],
            sort_order: nextOrder,
            is_available: is_available !== false // ✅ 預設 true（供應中）
        }])
        .select();

    if (error) return new result(ctx, error.message, 400).answer();
    new result(ctx, '餐點新增成功', 200, data).answer();
});

// ✅ 更新餐點（加上 options 與 is_available 欄位）
router.post('/update-dish', auth, async (ctx) => {
    const { id, name, price, category_id, unit, note, image_url, options, is_available } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!id) {
        return new result(ctx, '缺少餐點 ID', 400).answer();
    }

    // 如果有傳 category_id，就查名稱一起更新
    let categoryName = undefined;
    if (category_id) {
        const { data: catData, error: catError } = await supabase
            .from('categories')
            .select('name')
            .eq('id', category_id)
            .single();
        if (!catError) categoryName = catData.name;
    }

    const { data, error } = await supabase
        .from('dishes')
        .update({
            name,
            price: price ? Number(price) : undefined,
            category_id,
            category: categoryName,   // ✅ 同步更新 category 文字欄
            unit,
            note,
            image_url,
            options: options || [],
            is_available: is_available === undefined ? undefined : Boolean(is_available) // ✅ 支援更新上下架狀態
        })
        .eq('id', id)
        .eq('merchant_id', merchant_id)
        .select();

    if (error) return new result(ctx, error.message, 400).answer();
    new result(ctx, '餐點更新成功', 200, data).answer();
});

// ✅ 快速切換餐點「供應中／已售完」狀態
router.post('/toggle-dish-status', auth, async (ctx) => {
    const { id, is_available } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!id || typeof is_available !== 'boolean') {
        return new result(ctx, '缺少必要參數', 400).answer();
    }

    const { data, error } = await supabase
        .from('dishes')
        .update({ is_available })
        .eq('id', id)
        .eq('merchant_id', merchant_id)
        .select()
        .single();

    if (error) return new result(ctx, error.message, 400).answer();
    new result(ctx, is_available ? '已恢復供應' : '已標記為售完', 200, data).answer();
});

// ✅ 更新同分類內餐點的顯示順序
// @body { order: [dishId1, dishId2, ...] } 依陣列順序設定 sort_order
router.post('/reorder-dish', auth, async (ctx) => {
    const { order } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!Array.isArray(order) || order.length === 0) {
        return new result(ctx, '排序資料錯誤', 400).answer();
    }

    try {
        const updates = order.map((id, index) =>
            supabase
                .from('dishes')
                .update({ sort_order: index })
                .eq('id', id)
                .eq('merchant_id', merchant_id)
        );
        await Promise.all(updates);
        new result(ctx, '餐點排序已更新', 200).answer();
    } catch (err) {
        new result(ctx, '排序更新失敗', 400).answer();
    }
});

// 刪除餐點
router.post('/delete-dish', auth, async (ctx) => {
    const { id } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    const { error } = await supabase
        .from('dishes')
        .delete()
        .eq('id', id)
        .eq('merchant_id', merchant_id);

    if (error) return new result(ctx, '刪除失敗', 400).answer();
    new result(ctx, '餐點已刪除', 200).answer();
});

// 商家後台餐點列表（依分類排序、分類內依餐點排序）
router.get('/get-dishes', auth, async (ctx) => {
    const merchant_id = ctx.state.user.id;

    const { data, error } = await supabase
        .from('dishes')
        .select(`*, categories ( name, sort_order )`)
        .eq('merchant_id', merchant_id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });

    if (error) ctx.throw(500, error.message);

    new result(ctx, 'ok', 200, { list: data }).answer();
});


// ==========================================
// 🔓 顧客點餐 API（不需登入）
// ==========================================

router.get('/public-dishes', async (ctx) => {
    try {
        const target_merchant_id = '26597e0a-7153-42b0-a5c0-c2e33be38b7d';

        const { data, error } = await supabase
            .from('dishes')
            .select(`
                *,
                categories ( name, sort_order )
            `)
            .eq('merchant_id', target_merchant_id)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true });

        if (error) throw error;

        new result(ctx, 'ok', 200, { list: data || [] }).answer();
        
    } catch (err) {
        ctx.status = 500;
        ctx.body = { msg: "後端報錯", error: err.message };
    }
});

module.exports = router.routes();