const router = new (require('koa-router'))();
const result = require('../../config/result.js');  // 引入統一回傳格式
const supabase = require('../../config/supabase.js'); // 引入 Supabase 設定

// 注意：這裡暫時註解掉 auth，方便測試
// const auth = require('../../config/auth.js'); 

/**
 * @route   POST /api/order/create
 * @desc    顧客送出訂單 (測試版：免 Token，支援多餐廳 slug)
 */
router.post('/create', async (ctx) => {
    try {
        const { items, totalAmount, tableNum, slug } = ctx.request.body;

        // 1. 基本檢查
        if (!items || items.length === 0) {
            return new result(ctx, '購物車是空的喔 🐾', 400).answer();
        }

        // 2. 準備寫入資料
        const shopSlug = slug || 'meowzi';
        const merchant_id = '00000000-0000-0000-0000-000000000000'; 

        const { data, error } = await supabase
            .from('orders')
            .insert([{
                slug: shopSlug,
                merchant_id: merchant_id,
                table_num: tableNum || '測試桌號',
                items: items,
                total_amount: totalAmount,
                status: 'pending',
                created_at: new Date()
            }])
            .select();

        if (error) {
            console.error('Supabase 寫入失敗:', error.message);
            return new result(ctx, `送單失敗: ${error.message}`, 400).answer();
        }

        // 3. 成功回傳
        new result(ctx, '喵子食堂已收到您的訂單！(測試環境)', 200, data[0]).answer();

    } catch (err) {
        console.error('Order Error:', err);
        ctx.throw(500, '伺服器內部錯誤');
    }
}); 

/**
 * @route   GET /api/order/list
 * @desc    商家獲取「待處理」訂單列表 (支援 ?shop=meowzi)
 */
router.get('/list', async (ctx) => {
    try {
        const shopSlug = ctx.query.shop || 'meowzi';

        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('slug', shopSlug)
            .eq('status', 'pending')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('查詢失敗:', error.message);
            return new result(ctx, '查詢失敗', 400).answer();
        }
        
        new result(ctx, '獲取新訂單成功', 200, data).answer();
    } catch (err) {
        ctx.throw(500, '無法獲取訂單列表');
    }
});

/**
 * @route   POST /api/order/accept
 * @desc    商家接單 (將狀態改為 accepted)
 */
router.post('/accept', async (ctx) => {
    try {
        const { orderId } = ctx.request.body;
        
        const { data, error } = await supabase
            .from('orders')
            .update({ status: 'accepted' })
            .eq('id', orderId)
            .select();

        if (error) throw error;
        new result(ctx, '已成功接單！喵～', 200, data[0]).answer();
    } catch (err) {
        new result(ctx, '接單失敗', 400).answer();
    }
});

module.exports = router.routes();