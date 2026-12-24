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
 * @desc    商家獲取「待處理」與「製作中」訂單列表 (支援 ?shop=meowzi)
 */
router.get('/list', async (ctx) => {
    try {
        const shopSlug = ctx.query.shop || 'meowzi';

        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('slug', shopSlug)
            .in('status', ['pending', 'preparing'])
            .order('created_at', { ascending: false });

        if (error) {
            console.error('查詢失敗:', error.message);
            return new result(ctx, '查詢失敗', 400).answer();
        }
        
        new result(ctx, '獲取訂單成功', 200, data).answer();
    } catch (err) {
        ctx.throw(500, '無法獲取訂單列表');
    }
});

/**
 * @route   POST /api/order/prepare
 * @desc    商家按下接單 (將狀態改為 preparing 製作中)
 */
router.post('/prepare', async (ctx) => {
    try {
        const { orderId } = ctx.request.body;

        if (!orderId) {
            return new result(ctx, '缺少 orderId', 400).answer();
        }

        const { data, error } = await supabase
            .from('orders')
            .update({ status: 'preparing' })
            .eq('id', orderId)
            .select();

        if (error) throw error;
        new result(ctx, '已開始製作！喵～', 200, data[0]).answer();
    } catch (err) {
        console.error('更新製作中失敗:', err);
        new result(ctx, '更新製作中失敗', 400).answer();
    }
});

/**
 * @route   POST /api/order/accept
 * @desc    商家完成出餐 (將狀態改為 accepted)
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
        new result(ctx, '已成功完成訂單！喵～', 200, data[0]).answer();
    } catch (err) {
        new result(ctx, '接單失敗', 400).answer();
    }
});

/**
 * @route   POST /api/order/delete
 * @desc    商家刪除訂單 (將狀態改為 delete)
 */
router.post('/delete', async (ctx) => {
    try {
        const { orderId } = ctx.request.body;

        if (!orderId) {
            return new result(ctx, '缺少 orderId', 400).answer();
        }

        const { data, error } = await supabase
            .from('orders')
            .update({ status: 'delete' })
            .eq('id', orderId)
            .select();

        if (error) throw error;
        new result(ctx, '已刪除訂單！', 200, data[0]).answer();
    } catch (err) {
        console.error('刪除訂單失敗:', err);
        new result(ctx, '刪除失敗', 400).answer();
    }
});

/**
 * @route   POST /api/order/update
 * @desc    商家編輯訂單內容（桌號、品項、總金額）
 */
router.post('/update', async (ctx) => {
    try {
        const { orderId, table_num, items, total_amount } = ctx.request.body;

        if (!orderId) {
            return new result(ctx, '缺少 orderId', 400).answer();
        }
        if (!Array.isArray(items) || items.length === 0) {
            return new result(ctx, '訂單至少要保留一項餐點喔（要清空請直接刪除訂單）', 400).answer();
        }

        const { data, error } = await supabase
            .from('orders')
            .update({
                table_num: table_num || '未知桌號',
                items: items,
                total_amount: total_amount
            })
            .eq('id', orderId)
            .select();

        if (error) throw error;
        new result(ctx, '訂單已更新！', 200, data[0]).answer();
    } catch (err) {
        console.error('更新訂單失敗:', err);
        new result(ctx, '更新訂單失敗', 400).answer();
    }
});

/**
 * @route   GET /api/order/history
 * @desc    查詢指定日期的訂單紀錄（預設今天，status 可傳 accepted / delete / all）
 */
router.get('/history', async (ctx) => {
    try {
        const shopSlug = ctx.query.shop || 'meowzi';
        const dateStr = ctx.query.date; // 格式：YYYY-MM-DD
        const statusFilter = ctx.query.status || 'accepted'; // 'accepted' | 'delete' | 'all'

        // 計算台灣時間 (UTC+8) 的當天 00:00:00 ~ 23:59:59
        let targetDate = dateStr;
        if (!targetDate) {
            const now = new Date();
            const twOffset = 8 * 60 * 60 * 1000;
            const twNow = new Date(now.getTime() + twOffset);
            targetDate = twNow.toISOString().slice(0, 10);
        }

        const startISO = new Date(`${targetDate}T00:00:00+08:00`).toISOString();
        const endISO = new Date(`${targetDate}T23:59:59.999+08:00`).toISOString();

        let query = supabase
            .from('orders')
            .select('*')
            .eq('slug', shopSlug)
            .gte('created_at', startISO)
            .lte('created_at', endISO)
            .order('created_at', { ascending: false });

        if (statusFilter === 'accepted') {
            query = query.eq('status', 'accepted');
        } else if (statusFilter === 'delete') {
            query = query.eq('status', 'delete');
        } else {
            query = query.in('status', ['accepted', 'delete']);
        }

        const { data, error } = await query;

        if (error) {
            console.error('查詢歷史訂單失敗:', error.message);
            return new result(ctx, '查詢歷史訂單失敗', 400).answer();
        }

        new result(ctx, '獲取歷史訂單成功', 200, data).answer();
    } catch (err) {
        console.error('History Error:', err);
        ctx.throw(500, '無法獲取歷史訂單');
    }
});

/**
 * @route   POST /api/order/restore
 * @desc    還原已刪除的訂單 (將狀態改回 pending)
 */
router.post('/restore', async (ctx) => {
    try {
        const { orderId } = ctx.request.body;
        if (!orderId) {
            return new result(ctx, '缺少 orderId', 400).answer();
        }

        const { data, error } = await supabase
            .from('orders')
            .update({ status: 'pending' })
            .eq('id', orderId)
            .select();

        if (error) throw error;
        new result(ctx, '已還原訂單！', 200, data[0]).answer();
    } catch (err) {
        console.error('還原訂單失敗:', err);
        new result(ctx, '還原失敗', 400).answer();
    }
});

module.exports = router.routes();