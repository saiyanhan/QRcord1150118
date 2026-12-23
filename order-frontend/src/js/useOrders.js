import { ref } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`

export function useOrders() {
  const urlParams = new URLSearchParams(window.location.search)
  const shopSlug = urlParams.get('shop') || 'meowzi'

  const orders = ref([])
  const isLoadingOrders = ref(false)
  // 記錄每張訂單的按鈕狀態：undefined('接單') / 'preparing'('製作中') / 'confirming'('確定完成嗎 是/否')
  const orderSteps = ref({})
  let pollTimer = null

  // 撈取待處理訂單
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

  // 按「接單」→ 變成「製作中」
  const startPreparing = (orderId) => {
    orderSteps.value[orderId] = 'preparing'
  }

  // 按「製作中」→ 變成「確定完成嗎？ 是 / 否」
  const askConfirm = (orderId) => {
    orderSteps.value[orderId] = 'confirming'
  }

  // 按「否」→ 回到「製作中」
  const cancelConfirm = (orderId) => {
    orderSteps.value[orderId] = 'preparing'
  }

  // 按「是」→ 呼叫 API 改成 accepted 並從畫面移除
  const acceptOrder = async (orderId) => {
    try {
      const res = await axios.post(`${API_BASE}/api/order/accept`, { orderId })
      if (res.status === 200) {
        orders.value = orders.value.filter(o => o.id !== orderId)
        delete orderSteps.value[orderId]
      }
    } catch (err) {
      console.error('接單完成失敗:', err)
      alert('操作失敗：' + (err.response?.data?.msg || err.message))
    }
  }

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
    orderSteps,
    isLoadingOrders,
    fetchOrders,
    startPreparing,
    askConfirm,
    cancelConfirm,
    acceptOrder,
    startPolling,
    stopPolling
  }
}