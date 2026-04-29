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

// ✅ 新增餐點（加上 options 欄位）
router.post('/upload-dish', auth, async (ctx) => {
    const { name, price, category_id, unit, note, image_url, options } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!name || !price || !category_id) {
        return new result(ctx, '請填寫必要欄位', 400).answer();
    }

    const { data, error } = await supabase
        .from('dishes')
        .insert([{
            name,
            price: Number(price),
            category_id,
            unit: unit || '份',
            note: note || '',
            image_url: image_url || '',
            merchant_id,
            options: options || []   // ✅ 存入 options
        }])
        .select();

    if (error) return new result(ctx, error.message, 400).answer();
    new result(ctx, '餐點新增成功', 200, data).answer();
});

// ✅ 更新餐點（加上 options 欄位）
router.post('/update-dish', auth, async (ctx) => {
    const { id, name, price, category_id, unit, note, image_url, options } = ctx.request.body;
    const merchant_id = ctx.state.user.id;

    if (!id) {
        return new result(ctx, '缺少餐點 ID', 400).answer();
    }

    const { data, error } = await supabase
        .from('dishes')
        .update({
            name,
            price: price ? Number(price) : undefined,
            category_id,
            unit,
            note,
            image_url,
            options: options || []   // ✅ 更新 options
        })
        .eq('id', id)
        .eq('merchant_id', merchant_id)
        .select();

    if (error) return new result(ctx, error.message, 400).answer();
    new result(ctx, '餐點更新成功', 200, data).answer();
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

// 商家後台餐點列表
router.get('/get-dishes', auth, async (ctx) => {
    const merchant_id = ctx.state.user.id;

    const { data, error } = await supabase
        .from('dishes')
        .select(`*, categories ( name )`)
        .eq('merchant_id', merchant_id)
        .order('created_at', { ascending: false });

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
                categories ( name )
            `)
            .eq('merchant_id', target_merchant_id)
            .order('created_at', { ascending: false });

        if (error) throw error;

        new result(ctx, 'ok', 200, { list: data || [] }).answer();
        
    } catch (err) {
        ctx.status = 500;
        ctx.body = { msg: "後端報錯", error: err.message };
    }
});

module.exports = router.routes();