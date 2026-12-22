import { ref, computed, watch } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`

// 從 URL 讀取桌號與店家代碼，例如 ?shop=meowzi&table=A1
const urlParams = new URLSearchParams(window.location.search)
const tableNum = urlParams.get('table') || '未知桌號'
const shopSlug = urlParams.get('shop') || 'meowzi'

export function useCart() {
  const cart = ref([])
  const isModalOpen = ref(false)
  const isCartModalOpen = ref(false)
  const selectedDish = ref(null)
  const orderQuantity = ref(1)
  const specialInstructions = ref('')
  const tempSelections = ref({})

  // --- 計算屬性 ---
  const totalAmount = computed(() => cart.value.reduce((sum, item) => sum + item.totalPrice, 0))
  const cartCount = computed(() => cart.value.reduce((sum, item) => sum + item.quantity, 0))

  // --- 內部函式 ---
  const closeModal = () => { isModalOpen.value = false }
  const openCartModal = () => { isCartModalOpen.value = true }
  const closeCartModal = () => { isCartModalOpen.value = false }

  const addToCart = (dish) => {
    selectedDish.value = dish
    orderQuantity.value = 1
    specialInstructions.value = ''
    // 初始值改為存整個 { label, extraPrice } 物件
    const initial = {}
    if (dish.options && Array.isArray(dish.options)) {
      dish.options.forEach(opt => { initial[opt.title] = null })
    }
    tempSelections.value = initial
    isModalOpen.value = true
  }

  const confirmOrder = () => {
    if (!selectedDish.value) return

    // 加價計算：直接讀 extraPrice 欄位，不再解析字串
    let optionsExtraPrice = 0
    Object.values(tempSelections.value).forEach(val => {
      if (val?.extraPrice) optionsExtraPrice += Number(val.extraPrice)
    })
    const unitPrice = selectedDish.value.price + optionsExtraPrice

    // 比對時用 label 字串（方便顯示與比對）
    const selectionsForCompare = {}
    Object.entries(tempSelections.value).forEach(([key, val]) => {
      selectionsForCompare[key] = val?.label ?? val
    })

    const existingIndex = cart.value.findIndex(item =>
      item.dishId === selectedDish.value.id &&
      JSON.stringify(item.options) === JSON.stringify(selectionsForCompare)
    )

    if (existingIndex > -1) {
      cart.value[existingIndex].quantity += orderQuantity.value
      cart.value[existingIndex].totalPrice = cart.value[existingIndex].quantity * unitPrice
    } else {
      cart.value.push({
        id: Date.now(),
        dishId: selectedDish.value.id,
        name: selectedDish.value.name,
        price: unitPrice,
        quantity: orderQuantity.value,
        options: selectionsForCompare, // 購物車只存顯示用的 label 字串
        note: specialInstructions.value,
        totalPrice: unitPrice * orderQuantity.value
      })
    }
    closeModal()
  }

  const removeFromCart = (index) => {
    const item = cart.value[index]
    if (item.quantity > 1) {
      item.quantity -= 1
      item.totalPrice = item.price * item.quantity
    } else {
      cart.value.splice(index, 1)
    }
    if (cart.value.length === 0) closeCartModal()
  }

  const increaseQuantity = (index) => {
    const item = cart.value[index]
    item.quantity += 1
    item.totalPrice = item.price * item.quantity
  }

  const submitOrder = async () => {
    if (cart.value.length === 0) return
    try {
      const token = localStorage.getItem('nya_token')
      const orderData = {
        slug: shopSlug,
        items: cart.value,
        totalAmount: totalAmount.value,
        tableNum: tableNum,
        orderTime: new Date().toISOString()
      }
      const res = await axios.post(`${API_BASE}/api/order/create`, orderData, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      })
      if (res.status === 200 || res.status === 201) {
        alert(`訂單已送出，準備中！喵～ฅ^•ﻌ•^ฅ\n桌號：${tableNum}`)
        cart.value = []
        localStorage.removeItem('nya_cart')
        closeCartModal()
      }
    } catch (err) {
      if (err.response?.status === 401) {
        alert('登入已過期或未登入，請重新登入！')
      } else {
        alert('連線後端失敗，請稍後再試：' + (err.response?.data?.msg || err.message))
      }
    }
  }

  // --- 初始化與監聽 ---
  const initCart = () => {
    const savedCart = localStorage.getItem('nya_cart')
    if (savedCart) cart.value = JSON.parse(savedCart)
  }

  watch(cart, (newCart) => {
    localStorage.setItem('nya_cart', JSON.stringify(newCart))
  }, { deep: true })

  return {
    tableNum,
    shopSlug,
    cart, isModalOpen, isCartModalOpen, selectedDish, orderQuantity, specialInstructions, tempSelections,
    totalAmount, cartCount,
    addToCart, closeModal, openCartModal, closeCartModal, confirmOrder, removeFromCart, increaseQuantity, submitOrder, initCart
  }
}