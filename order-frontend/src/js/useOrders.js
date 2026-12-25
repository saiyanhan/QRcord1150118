import { ref } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`

export function useOrders() {
  const urlParams = new URLSearchParams(window.location.search)
  const shopSlug = urlParams.get('shop') || 'meowzi'

  const orders = ref([])
  const isLoadingOrders = ref(false)
  // 記錄「正在顯示 是/否 確認完成框」的訂單
  const orderSteps = ref({})
  // 記錄每張訂單的編輯/刪除狀態：undefined / 'menu' / 'confirm'
  const deleteSteps = ref({})
  // 暫存正在編輯中的訂單草稿 { [orderId]: { table_num, items, total_amount } }
  const editingDrafts = ref({})
  let pollTimer = null

  // --- 新訂單提示音設定 ---
  const soundEnabled = ref(localStorage.getItem('nya_order_sound') !== 'off')
  let isFirstFetch = true
  let knownOrderIds = new Set()

  // 使用 Web Audio API 播放清脆的「叮咚」兩聲
  const playNewOrderSound = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const now = ctx.currentTime

      const playTone = (freq, startTime, duration, volume = 0.25) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, startTime)

        gain.gain.setValueAtTime(0.001, startTime)
        gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)

        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(startTime)
        osc.stop(startTime + duration)
      }

      // 叮（E5: 659Hz）→ 咚（C5: 523Hz）
      playTone(659.25, now, 0.22)
      playTone(523.25, now + 0.18, 0.35)
    } catch (err) {
      console.warn('無法播放提示音:', err)
    }
  }

  // 切換提示音開關（開啟時順便播一聲讓瀏覽器解鎖音效權限）
  const toggleSound = () => {
    soundEnabled.value = !soundEnabled.value
    localStorage.setItem('nya_order_sound', soundEnabled.value ? 'on' : 'off')
    if (soundEnabled.value) {
      playNewOrderSound()
    }
  }

  // 撈取待處理 & 製作中訂單
  const fetchOrders = async () => {
    isLoadingOrders.value = true
    try {
      const res = await axios.get(`${API_BASE}/api/order/list`, {
        params: { shop: shopSlug }
      })
      const list = Array.isArray(res.data?.data) ? res.data.data : []

      if (isFirstFetch) {
        // 第一次進頁面只記錄現有 ID，不播放提示音
        knownOrderIds = new Set(list.map(o => o.id))
        isFirstFetch = false
      } else {
        // 檢查是否有「之前沒見過」的新訂單
        const hasNewOrder = list.some(o => !knownOrderIds.has(o.id))
        if (hasNewOrder && soundEnabled.value) {
          playNewOrderSound()
        }
        knownOrderIds = new Set(list.map(o => o.id))
      }

      orders.value = list
    } catch (err) {
      console.error('讀取訂單列表失敗:', err)
    } finally {
      isLoadingOrders.value = false
    }
  }

  // 按「接單」→ 寫入資料庫 status = 'preparing'
  const startPreparing = async (orderId) => {
    try {
      const res = await axios.post(`${API_BASE}/api/order/prepare`, { orderId })
      if (res.status === 200) {
        const target = orders.value.find(o => o.id === orderId)
        if (target) target.status = 'preparing'
      }
    } catch (err) {
      console.error('更新製作中失敗:', err)
      alert('操作失敗：' + (err.response?.data?.msg || err.message))
    }
  }

  // 按「製作中」→ 顯示「確定完成嗎？ 是 / 否」
  const askConfirm = (orderId) => {
    orderSteps.value[orderId] = 'confirming'
  }

  // 按「否」→ 關閉確認，回到「製作中」
  const cancelConfirm = (orderId) => {
    delete orderSteps.value[orderId]
  }

  // 按「是」→ 呼叫 API 改成 accepted 並從畫面移除
  const acceptOrder = async (orderId) => {
    try {
      const res = await axios.post(`${API_BASE}/api/order/accept`, { orderId })
      if (res.status === 200) {
        orders.value = orders.value.filter(o => o.id !== orderId)
        delete orderSteps.value[orderId]
        delete deleteSteps.value[orderId]
        delete editingDrafts.value[orderId]
      }
    } catch (err) {
      console.error('接單完成失敗:', err)
      alert('操作失敗：' + (err.response?.data?.msg || err.message))
    }
  }

  const startPolling = (intervalMs = 5000) => {
    stopPolling()
    isFirstFetch = true
    fetchOrders()
    pollTimer = setInterval(fetchOrders, intervalMs)
  }

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  // 按「編輯」→ 進入編輯模式（或再按一次收起）
  const toggleEditMenu = (orderId) => {
    if (deleteSteps.value[orderId]) {
      delete deleteSteps.value[orderId]
      delete editingDrafts.value[orderId]
    } else {
      const target = orders.value.find(o => o.id === orderId)
      if (!target) return
      // 深拷貝一份草稿，取消時才不會動到原本資料
      editingDrafts.value[orderId] = {
        table_num: target.table_num,
        items: JSON.parse(JSON.stringify(target.items || [])),
        total_amount: target.total_amount
      }
      deleteSteps.value[orderId] = 'menu'
    }
  }

  // 按「刪除」→ 顯示「確定要刪除嗎？ 是 / 否」
  const askDelete = (orderId) => {
    deleteSteps.value[orderId] = 'confirm'
  }

  // 按「否」→ 取消刪除，回到原本狀態
  const cancelDelete = (orderId) => {
    delete deleteSteps.value[orderId]
    delete editingDrafts.value[orderId]
  }

  // 按「是」→ 呼叫 API 將資料庫 status 改成 'delet' 並從畫面移除
  const deleteOrder = async (orderId) => {
    try {
      const res = await axios.post(`${API_BASE}/api/order/delete`, { orderId })
      if (res.status === 200) {
        orders.value = orders.value.filter(o => o.id !== orderId)
        delete orderSteps.value[orderId]
        delete deleteSteps.value[orderId]
        delete editingDrafts.value[orderId]
      }
    } catch (err) {
      console.error('刪除訂單失敗:', err)
      alert('刪除失敗：' + (err.response?.data?.msg || err.message))
    }
  }

  // 重新計算草稿總金額
  const recalcDraftTotal = (draft) => {
    draft.total_amount = draft.items.reduce((sum, item) => sum + Number(item.totalPrice || 0), 0)
  }

  // 修改草稿內單一品項數量（delta: +1 或 -1）
  const updateDraftItemQty = (orderId, itemIndex, delta) => {
    const draft = editingDrafts.value[orderId]
    if (!draft) return
    const item = draft.items[itemIndex]
    if (!item) return

    const unitPrice = item.quantity > 0 ? Number(item.totalPrice) / item.quantity : 0
    const nextQty = item.quantity + delta
    if (nextQty <= 0) {
      // 數量減到 0 就直接移除該品項
      draft.items.splice(itemIndex, 1)
    } else {
      item.quantity = nextQty
      item.totalPrice = Math.round(unitPrice * nextQty)
    }
    recalcDraftTotal(draft)
  }

  // 直接刪除草稿內的單一品項
  const removeDraftItem = (orderId, itemIndex) => {
    const draft = editingDrafts.value[orderId]
    if (!draft) return
    draft.items.splice(itemIndex, 1)
    recalcDraftTotal(draft)
  }

  // 儲存編輯結果到資料庫
  const saveOrderEdit = async (orderId) => {
    const draft = editingDrafts.value[orderId]
    if (!draft) return
    if (draft.items.length === 0) {
      alert('訂單至少要保留一項餐點喔！若要清空請按「刪除訂單」。')
      return
    }

    try {
      const res = await axios.post(`${API_BASE}/api/order/update`, {
        orderId,
        table_num: draft.table_num,
        items: draft.items,
        total_amount: draft.total_amount
      })
      if (res.status === 200) {
        const target = orders.value.find(o => o.id === orderId)
        if (target) {
          target.table_num = draft.table_num
          target.items = draft.items
          target.total_amount = draft.total_amount
        }
        delete editingDrafts.value[orderId]
        delete deleteSteps.value[orderId]
      }
    } catch (err) {
      console.error('更新訂單失敗:', err)
      alert('儲存失敗：' + (err.response?.data?.msg || err.message))
    }
  }

  // 在編輯草稿中「新增」或「替換」一道菜（itemIndex === null 代表加新菜）
  const applyDraftItem = (orderId, itemIndex, newItem) => {
    const draft = editingDrafts.value[orderId]
    if (!draft) return

    if (itemIndex === null || itemIndex === undefined) {
      draft.items.push(newItem)
    } else {
      draft.items[itemIndex] = newItem
    }
    recalcDraftTotal(draft)
  }

  // --- 歷史訂單 & 當日訂單 ---
  const getTodayStr = () => {
    const now = new Date()
    const tw = new Date(now.getTime() + 8 * 60 * 60 * 1000)
    return tw.toISOString().slice(0, 10)
  }

  const historyOrders = ref([])
  const isLoadingHistory = ref(false)
  const historyDate = ref(getTodayStr())
  const historyStatus = ref('accepted') // 'accepted' | 'delet' | 'all'

  // 查詢指定日期與狀態的訂單
  const fetchHistoryOrders = async (date = historyDate.value, status = historyStatus.value) => {
    isLoadingHistory.value = true
    try {
      const res = await axios.get(`${API_BASE}/api/order/history`, {
        params: { shop: shopSlug, date, status }
      })
      historyOrders.value = Array.isArray(res.data?.data) ? res.data.data : []
    } catch (err) {
      console.error('讀取歷史訂單失敗:', err)
    } finally {
      isLoadingHistory.value = false
    }
  }

  // 還原已刪除訂單（改回 pending）
  const restoreOrder = async (orderId) => {
    try {
      const res = await axios.post(`${API_BASE}/api/order/restore`, { orderId })
      if (res.status === 200) {
        historyOrders.value = historyOrders.value.filter(o => o.id !== orderId)
        fetchOrders()
      }
    } catch (err) {
      console.error('還原訂單失敗:', err)
      alert('還原失敗：' + (err.response?.data?.msg || err.message))
    }
  }

  return {
    orders,
    orderSteps,
    isLoadingOrders,
    deleteSteps,
    editingDrafts,
    soundEnabled,
    toggleSound,
    playNewOrderSound,
    toggleEditMenu,
    askDelete,
    cancelDelete,
    deleteOrder,
    updateDraftItemQty,
    removeDraftItem,
    saveOrderEdit,
    fetchOrders,
    startPreparing,
    askConfirm,
    cancelConfirm,
    acceptOrder,
    startPolling,
    stopPolling,
    historyOrders,
    isLoadingHistory,
    historyDate,
    historyStatus,
    fetchHistoryOrders,
    restoreOrder,
    applyDraftItem
  }
}