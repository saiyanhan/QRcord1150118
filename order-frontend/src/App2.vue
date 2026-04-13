<script setup>
import { ref, onMounted, watch, computed } from 'vue'
import axios from 'axios'

// --- 狀態管理 ---
const menuData = ref([])
const activeCategory = ref('') 

// --- 購物車與彈窗狀態 ---
const isModalOpen = ref(false)
const selectedDish = ref(null)
const orderQuantity = ref(1)
const specialInstructions = ref('') 
const tempSelections = ref({}) // 存放動態選中的特製選項 (如: { "蛋的熟度": "全熟" })
const cart = ref([]) 

// --- 計算屬性 ---
const totalAmount = computed(() => {
  return cart.value.reduce((sum, item) => sum + item.totalPrice, 0)
})

const cartCount = computed(() => {
  return cart.value.reduce((sum, item) => sum + item.quantity, 0)
})

// --- 取得菜單資料 ---
const fetchMenu = async () => {
  try {
    // 確保這裡的 URL 與您的後端一致
    const res = await axios.get('http://localhost:3000/api/product/public-dishes')
    const list = res.data.data?.list || res.data.list || []
    
    // 按照圖片中的順序自定義排序
    const customOrder = ['飲料', '炸物', '喵子小點', '魔法辣肉醬', '土鍋湯烏龍', '麵食', '雙拼丼飯', '丼飯']

    const groups = {}
    list.forEach(item => {
      const catName = item.categories?.name || item.category || '未分類'
      if (!groups[catName]) {
        groups[catName] = { name: catName, dishes: [] }
      }
      groups[catName].dishes.push(item)
    })

    // 轉換為陣列並排序
    menuData.value = Object.values(groups).sort((a, b) => {
      const indexA = customOrder.indexOf(a.name)
      const indexB = customOrder.indexOf(b.name)
      return (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB)
    })

    if (menuData.value.length > 0) activeCategory.value = menuData.value[0].name
  } catch (err) {
    console.error('抓取失敗:', err)
  }
}

// --- 點擊分類捲動 ---
const scrollToCategory = (name) => {
  activeCategory.value = name
  const el = document.getElementById(`cat-${name}`)
  if (el) {
    const offset = 110 
    const elementPosition = el.getBoundingClientRect().top + window.pageYOffset
    window.scrollTo({ top: elementPosition - offset, behavior: 'smooth' })
  }
}

// --- 開啟彈窗並初始化選項 ---
const addToCart = (dish) => {
  selectedDish.value = dish
  orderQuantity.value = 1 
  specialInstructions.value = '' 
  
  // 初始化動態選項：預設選中每一組的第一個值
  const initial = {}
  if (dish.options && Array.isArray(dish.options)) {
    dish.options.forEach(opt => {
      initial[opt.title] = opt.values[0]
    })
  }
  tempSelections.value = initial
  isModalOpen.value = true
}

const closeModal = () => { isModalOpen.value = false }

// --- 確認加入購物車 ---
const confirmOrder = () => {
  if (!selectedDish.value) return

  // 將選中的按鈕選項轉為文字 (例如: "蛋的熟度: 全熟, 份量調整: 正常")
  const selectionsText = Object.entries(tempSelections.value)
    .map(([key, value]) => `${key}: ${value}`)
    .join(', ')

  const orderItem = {
    id: Date.now(), 
    dishId: selectedDish.value.id,
    name: selectedDish.value.name,
    price: selectedDish.value.price,
    quantity: orderQuantity.value,
    // 結合標籤與手動備註
    note: selectionsText + (specialInstructions.value ? ` | ${specialInstructions.value}` : ''),
    totalPrice: selectedDish.value.price * orderQuantity.value
  }
  
  cart.value.push(orderItem) 
  closeModal() 
}

onMounted(() => { fetchMenu() })

// 禁止背景滑動
watch(isModalOpen, (newValue) => {
  document.body.style.overflow = newValue ? 'hidden' : ''
})
</script>

<template>
  <div class="nya-app">
    <header class="main-header">
      <div class="header-flex">
        <a class="header-brand" href="#">
          <img src="/images/logo.png" alt="Logo" class="header-logo">
          <span class="brand-text">喵子食堂</span>
        </a>
        <nav class="header-menu">
          <ul class="header-nav">
            <li><a href="#" class="header-link">登入</a></li>
          </ul>
        </nav>
      </div>
    </header>
    
    <main class="main-content">
      <section class="shop-banner">
        <div class="banner-overlay">
          <div class="banner-info">
            <h1 class="shop-title">日式家庭料理・洋食</h1>
            <p class="shop-desc">/•᷅‎‎•᷄\୭ニャンコ食堂 營業時間：18:00-00:30/•᷅‎‎•᷄\୭</p>
            <p class="shop-desc">台南市中西區海安路一段53號 | 06-2234949</p>
          </div>
        </div>
      </section>

      <nav class="category-nav">
        <div class="container nav-scroll-wrapper">
          <button 
            v-for="group in menuData" :key="group.name"
            :class="['nav-item', { active: activeCategory === group.name }]"
            @click="scrollToCategory(group.name)"
          >
            {{ group.name }}
          </button>
        </div>
      </nav>

      <div class="container">
        <section v-for="group in menuData" :key="group.name" :id="'cat-' + group.name" class="menu-group">
          <h2 class="category-title">{{ group.name }}</h2>
          <div class="dishes-grid">
            <div v-for="dish in group.dishes" :key="dish.id" class="dish-card" @click="addToCart(dish)">
              <div class="dish-detail">
                <h4 class="dish-name">{{ dish.name }}</h4>
                <p class="dish-note">{{ dish.note || '日式職人手作料理' }}</p>
                <div class="dish-footer">
                  <span class="dish-price">${{ dish.price }}</span>
                  <button class="add-btn">
                    <span class="plus-icon">+</span>
                  </button>
                </div>
              </div>
              <div class="dish-image-box">
                <img v-if="dish.image_url" :src="dish.image_url" class="dish-img" />
                <div v-else class="no-img">Nya</div>
              </div>
            </div>
          </div>
        </section>
        <section class="spacer">餐點到底囉~</section>
      </div>
    </main>

    <div v-if="cartCount > 0" class="cart-fab">
      <div class="cart-info">
        <span class="cart-badge">{{ cartCount }}</span>
        <span class="cart-total">總計 ${{ totalAmount }}</span>
      </div>
      <button class="btn-checkout">查看訂單</button>
    </div>

    <div v-if="isModalOpen" class="modal-overlay" @click="closeModal">
      <div class="modal-container" @click.stop>
        <button class="close-x" @click="closeModal">×</button>
        
        <div class="modal-header">
          <h3>{{ selectedDish?.name }}</h3>
        </div>

        <div class="modal-body">
          <div class="modal-dish-info">
            <img :src="selectedDish?.image_url" class="modal-img" v-if="selectedDish?.image_url">
            <p class="modal-price">${{ selectedDish?.price }}</p>
          </div>

          <div v-if="selectedDish?.options && selectedDish.options.length > 0">
            <div v-for="(group, idx) in selectedDish.options" :key="idx" class="setting-item">
              <label>{{ group.title }}</label>
              <div class="option-group">
                <button 
                  v-for="val in group.values" :key="val"
                  :class="['option-btn', { active: tempSelections[group.title] === val }]"
                  @click="tempSelections[group.title] = val"
                >
                  {{ val }}
                </button>
              </div>
            </div>
          </div>

          <div class="setting-item">
            <label>點餐數量</label>
            <div class="qty-control">
              <button class="qty-btn" @click="orderQuantity > 1 ? orderQuantity-- : null">-</button>
              <span class="qty-num">{{ orderQuantity }}</span>
              <button class="qty-btn" @click="orderQuantity++">+</button>
            </div>
          </div>

          <div class="setting-item">
            <label>其他需求 (如：去蔥、不加醬)</label>
            <textarea v-model="specialInstructions" class="modal-textarea" placeholder="請輸入您的需求..."></textarea>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-confirm" @click="confirmOrder">確認加入購物車</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 分類導覽列 */
.category-nav { position: sticky; top: 54px; background-color: rgba(253, 252, 251, 0.95); z-index: 999; border-bottom: 1px solid #efebe9; padding: 12px 0; }
.nav-scroll-wrapper { display: flex; overflow-x: auto; gap: 10px; padding: 0 15px; scrollbar-width: none; }
.nav-scroll-wrapper::-webkit-scrollbar { display: none; }
.nav-item { background: #fff; border: 1px solid #d7ccc8; color: #8d6e63; padding: 6px 18px; border-radius: 20px; font-size: 14px; cursor: pointer; white-space: nowrap; transition: 0.2s; }
.nav-item.active { background-color: #5d4037; color: #fff; border-color: #5d4037; font-weight: bold; }






.modal-textarea { width: 100%; height: 80px; padding: 10px; border: 1px solid #d7ccc8; border-radius: 8px; resize: none; margin-top: 5px; box-sizing: border-box; }
/* 購物車懸浮按鈕 */
.cart-fab { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); width: 90%; max-width: 400px; background: #5d4037; color: white; padding: 12px 20px; border-radius: 50px; display: flex; justify-content: space-between; align-items: center; box-shadow: 0 4px 15px rgba(0,0,0,0.3); z-index: 1000; }
.cart-badge { background: #fff; color: #5d4037; padding: 2px 10px; border-radius: 12px; font-weight: bold; }
.btn-checkout { background: #8d6e63; border: none; color: white; padding: 8px 20px; border-radius: 20px; cursor: pointer; font-weight: bold; }
</style>