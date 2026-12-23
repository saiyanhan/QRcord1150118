import { ref } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`

export function useOrders() {
  const urlParams = new URLSearchParams(window.location.search)
  const shopSlug = urlParams.get('shop') || 'meowzi'

  const orders = ref([])
  const isLoadingOrders = ref(false)
  let pollTimer = null

  // 撈取待處理訂單（支援多餐廳 ?shop=meowzi）
  const fetchOrders = async () => {
    isLoadingOrders.value = true
    try {
      const res = await axios.get(`${API_BASE}/api/order/list`, {
        params: { shop: shopSlug }
      })
      orders.value = Array.isArray(res.data?.data) ? res.data.data : []
    } catch (err) {
      console.error('讀取訂單列表失敗:', err)
    } finally {
      isLoadingOrders.value = false
    }
  }

  // 商家接單（將狀態改為 accepted）
  const acceptOrder = async (orderId) => {
    try {
      const res = await axios.post(`${API_BASE}/api/order/accept`, { orderId })
      if (res.status === 200) {
        // 從待處理清單移除
        orders.value = orders.value.filter(o => o.id !== orderId)
        alert('已成功接單！喵～')
      }
    } catch (err) {
      console.error('接單失敗:', err)
      alert('接單失敗：' + (err.response?.data?.msg || err.message))
    }
  }

  // 開啟 / 關閉自動輪詢（預設每 5 秒抓一次新訂單）
  const startPolling = (intervalMs = 5000) => {
    stopPolling()
    fetchOrders()
    pollTimer = setInterval(fetchOrders, intervalMs)
  }

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  return {
    orders,
    isLoadingOrders,
    fetchOrders,
    acceptOrder,
    startPolling,
    stopPolling
  }
}