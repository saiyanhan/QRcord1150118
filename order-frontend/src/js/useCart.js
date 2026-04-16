import { ref, computed, watch } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`;

// 從 URL 讀取桌號，例如 ?table=A1
const tableNum = new URLSearchParams(window.location.search).get('table') || '未知桌號'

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
    const initial = {}
    if (dish.options && Array.isArray(dish.options)) {
      dish.options.forEach(opt => { initial[opt.title] = opt.values[0] })
    }
    tempSelections.value = initial
    isModalOpen.value = true
  }

  const confirmOrder = () => {
    if (!selectedDish.value) return
    let optionsExtraPrice = 0
    Object.values(tempSelections.value).forEach(val => {
      const match = val.match(/\+\$(\d+)/)
      if (match) optionsExtraPrice += parseInt(match[1])
    })
    const unitPrice = selectedDish.value.price + optionsExtraPrice
    
    const existingIndex = cart.value.findIndex(item => 
      item.dishId === selectedDish.value.id && 
      JSON.stringify(item.options) === JSON.stringify(tempSelections.value)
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
        options: { ...tempSelections.value },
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
        items: cart.value,
        totalAmount: totalAmount.value,
        tableNum: tableNum,
        orderTime: new Date().toISOString()
      }
      const res = await axios.post(`${API_BASE}/api/order/create`, orderData, {
        headers: { 'Authorization': `Bearer ${token}` }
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
        alert('連線後端失敗，請稍後再試。')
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
    cart, isModalOpen, isCartModalOpen, selectedDish, orderQuantity, tempSelections,
    totalAmount, cartCount,
    addToCart, closeModal, openCartModal, closeCartModal, confirmOrder, removeFromCart, increaseQuantity, submitOrder, initCart
  }
}