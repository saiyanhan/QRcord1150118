<script setup>
import { onMounted, watch } from 'vue'
import { ref } from 'vue'
import { useMenu } from './js/useMenu.js'
import { useCart } from './js/useCart.js'
import { useAdmin } from './js/useAdmin.js'

// --- 頁面切換 ---
const currentView = ref('menu') // 'menu' 或 'admin'

// 登入彈窗
const isLoginModalOpen = ref(false)
const loginEmail = ref('')
const loginPassword = ref('')
const loginError = ref('')

const handleLoginClick = (e) => {
  e.preventDefault()
  isLoginModalOpen.value = true
}

const closeLoginModal = () => {
  isLoginModalOpen.value = false
  loginError.value = ''
}

const handleLogin = async () => {
  try {
    const axios = (await import('axios')).default
    const API_BASE = `http://${window.location.hostname}:3000`
    const res = await axios.post(`${API_BASE}/api/login`, {
      email: loginEmail.value,
      password: loginPassword.value
    })
    if (res.data?.data?.token) {
      localStorage.setItem('nya_token', res.data.data.token)
      closeLoginModal()
      currentView.value = 'admin'
      fetchMenu() // 重新抓菜單讓管理端顯示最新資料
    }
  } catch (err) {
    loginError.value = '帳號或密碼錯誤，請再試一次。'
  }
}

const handleLogout = () => {
  localStorage.removeItem('nya_token')
  currentView.value = 'menu'
}

// --- 菜單 ---
const { menuData, activeCategory, fetchMenu, scrollToCategory } = useMenu()

// --- 購物車 ---
const {
  cart, isModalOpen, isCartModalOpen, selectedDish, orderQuantity, tempSelections,
  totalAmount, cartCount,
  addToCart, closeModal, openCartModal, closeCartModal, confirmOrder, removeFromCart, increaseQuantity, submitOrder, initCart
} = useCart()

// --- 管理後台 ---
const { updateDish, deleteDish } = useAdmin()

const handleUpdate = async (dish) => {
  await updateDish(dish)
}

const handleDelete = async (dishId) => {
  await deleteDish(dishId, () => fetchMenu())
}

// --- 生命週期 ---
onMounted(() => {
  fetchMenu()
  initCart()
})

watch([isModalOpen, isCartModalOpen, isLoginModalOpen], ([m1, m2, m3]) => {
  document.body.style.overflow = (m1 || m2 || m3) ? 'hidden' : ''
})
</script>

<template>
  <div class="nya-app">

    <!-- Header -->
    <header class="main-header">
      <div class="header-flex">
        <a class="header-brand" href="#">
          <img src="/images/logo.png" alt="Logo" class="header-logo">
          <span class="brand-text">喵子食堂</span>
        </a>
        <nav class="header-menu">
          <ul class="header-nav">
            <li v-if="currentView === 'menu'">
              <a href="#" class="header-link" @click="handleLoginClick">登入</a>
            </li>
            <li v-else>
              <a href="#" class="header-link" @click="handleLogout">登出</a>
            </li>
          </ul>
        </nav>
      </div>
    </header>

    <!-- 顧客點餐頁 -->
    <main v-if="currentView === 'menu'" class="main-content">
      <section class="shop-banner">
        <div class="banner-overlay">
          <div class="banner-info">
            <h1 class="shop-title">日式家庭料理・洋食</h1>
            <p class="shop-desc">/•᷅‎‎•᷄\୭ニャンコ食堂 營業時間：18:00-00:30/•᷅‎‎•᷄\୭</p>
            <p class="shop-desc">/•᷅‎‎•᷄\୭每週三、四公休）台南市中西區海安路一段53號/•᷅‎‎•᷄\୭</p>
            <p class="shop-desc">/•᷅‎‎•᷄\୭06-2234949/•᷅‎‎•᷄\୭</p>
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
            <div v-for="dish in group.dishes" :key="dish.id" class="dish-card">
              <div class="dish-detail">
                <h4 class="dish-name">{{ dish.name }}</h4>
                <p class="dish-note">{{ dish.note || '日式職人手作料理' }}</p>
                <div class="dish-footer">
                  <span class="dish-price">${{ dish.price }}</span>
                  <button class="add-btn" @click.stop="addToCart(dish)">
                    <span class="plus-icon">✚</span>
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

    <!-- 店家管理後台 -->
    <main v-else-if="currentView === 'admin'" class="main-content">
      <div class="container admin-panel">
        <h2 style="margin-top: 20px; color: #5d4037;">🐾 店家管理後台</h2>

        <div v-for="group in menuData" :key="group.name" class="menu-group">
          <h3 class="category-title">{{ group.name }}</h3>
          <div class="dishes-grid">
            <div v-for="dish in group.dishes" :key="dish.id" class="dish-card">
              <div class="dish-detail" style="width: 100%;">
                <input v-model="dish.name" class="admin-input" placeholder="餐點名稱" />
                <div style="display: flex; align-items: center; gap: 8px; margin: 8px 0;">
                  <span style="color: #8d6e63; font-size: 14px;">價格 $</span>
                  <input type="number" v-model="dish.price" class="admin-input" style="width: 80px;" />
                </div>
                <textarea v-model="dish.note" class="admin-input" placeholder="餐點備註" style="height: 60px; resize: none;"></textarea>
                <div style="display: flex; gap: 10px; margin-top: 10px;">
                  <button @click="handleUpdate(dish)" class="btn-confirm" style="flex: 1; padding: 8px;">儲存</button>
                  <button @click="handleDelete(dish.id)" style="background: #e57373; color: white; border: none; border-radius: 8px; padding: 8px 14px; cursor: pointer; font-weight: bold;">刪除</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- 購物車浮動按鈕（只在顧客頁顯示） -->
    <div v-if="cartCount > 0 && currentView === 'menu'" class="cart-fab" @click="openCartModal" style="cursor: pointer;">
      <div class="cart-info">
        <span class="cart-badge">{{ cartCount }}</span>
        <span class="cart-total">總計 ${{ totalAmount }}</span>
      </div>
      <button class="btn-checkout">查看訂單</button>
    </div>

    <!-- 登入彈窗 -->
    <div v-if="isLoginModalOpen" class="modal-overlay" @click="closeLoginModal">
      <div class="modal-container" @click.stop style="min-height: auto;">
        <div class="modal-header">
          <h3>店家登入</h3>
          <button class="close-x" @click="closeLoginModal">×</button>
        </div>
        <div class="modal-body">
          <div class="setting-item">
            <label>帳號（Email）</label>
            <input v-model="loginEmail" type="email" placeholder="請輸入帳號" style="width: 100%; padding: 10px; border: 1px solid #d7ccc8; border-radius: 8px; box-sizing: border-box;" />
          </div>
          <div class="setting-item">
            <label>密碼</label>
            <input v-model="loginPassword" type="password" placeholder="請輸入密碼" style="width: 100%; padding: 10px; border: 1px solid #d7ccc8; border-radius: 8px; box-sizing: border-box;" />
          </div>
          <p v-if="loginError" style="color: #e57373; font-size: 14px; margin-top: 8px;">{{ loginError }}</p>
        </div>
        <div class="modal-footer">
          <button class="btn-confirm" @click="handleLogin">登入</button>
        </div>
      </div>
    </div>

    <!-- 點餐客製化彈窗 -->
    <div v-if="isModalOpen" class="modal-overlay" @click="closeModal">
      <div class="modal-container" @click.stop>
        <div class="modal-header">
          <h3>{{ selectedDish?.name }}</h3>
          <button class="close-x" @click="closeModal">×</button>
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
              <button class="qty-btn" @click="orderQuantity++"><span class="plus-icon">+</span></button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-confirm" @click="confirmOrder">確認加入購物車</button>
        </div>
      </div>
    </div>

    <!-- 訂單明細彈窗 -->
    <div v-if="isCartModalOpen" class="modal-overlay" @click="closeCartModal">
      <div class="modal-container cart-detail-modal" @click.stop>
        <div class="modal-header">
          <h3>我的餐點明細</h3>
          <button class="close-x" @click="closeCartModal">×</button>
        </div>
        <div class="modal-body">
          <div v-if="cart.length === 0" class="empty-cart-msg">購物車目前是空的喔 🐾</div>
          <div v-for="(item, index) in cart" :key="item.id" class="cart-list-item">
            <div class="item-info">
              <div class="item-title">
                <span class="name">{{ item.name }}</span>
                <span class="qty">x {{ item.quantity }}</span>
              </div>
              <div class="item-options-summary">
                <span v-for="(val, key) in item.options" :key="key">
                  {{ key }}: {{ val }} /
                </span>
              </div>
            </div>
            <div class="item-price-action">
              <span class="price">${{ item.totalPrice }}</span>
              <div class="qty-editor" style="display: flex; align-items: center; gap: 8px; margin-top: 5px;">
                <button
                  @click.stop="removeFromCart(index)"
                  style="width: 26px; height: 26px; border-radius: 50%; border: 1px solid #ccc; background: white; cursor: pointer; display: flex; align-items: center; justify-content: center;"
                >
                  {{ item.quantity > 1 ? '−' : '🗑️' }}
                </button>
                <span style="font-weight: bold; min-width: 15px; text-align: center;">{{ item.quantity }}</span>
                <button
                  @click.stop="increaseQuantity(index)"
                  style="width: 26px; height: 26px; border-radius: 50%; border: 1px solid #ccc; background: white; cursor: pointer; display: flex; align-items: center; justify-content: center;"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer flex-column">
          <div class="cart-total-bar">
            <span>共 {{ cartCount }} 份餐點</span>
            <span class="total-price">總計 ${{ totalAmount }}</span>
          </div>
          <button class="btn-send-api" @click="submitOrder" :disabled="cart.length === 0">
            確認送出訂單
          </button>
        </div>
      </div>
    </div>

  </div>
</template>

<style scoped>
.admin-input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #d7ccc8;
  border-radius: 8px;
  font-size: 14px;
  font-family: inherit;
  box-sizing: border-box;
  margin-bottom: 4px;
}
.admin-input:focus {
  outline: none;
  border-color: #5d4037;
}
</style>

<style>
body {
  margin: 0; padding: 0;
  font-family: "PingFang TC", "Microsoft JhengHei", sans-serif;
  background-color: #fdfcfb;
  background-image: url('/images/background.jpg');
  background-repeat: repeat;
  background-attachment: fixed;
  background-size: 300px;
}
.spacer { height: 100px; display: flex; align-items: center; justify-content: center; color: #8d6e63; font-size: 14px; }
</style>