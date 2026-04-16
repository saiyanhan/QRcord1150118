<script setup>
import { onMounted, watch } from 'vue'
import { useMenu } from './js/useMenu.js' 
import { useCart } from './js/useCart.js'
// --- 1. 狀態管理 ---
const { menuData, activeCategory, fetchMenu, scrollToCategory } = useMenu()

// 3. 從 useCart 拿走你要的功能
const { 
  cart, isModalOpen, isCartModalOpen, selectedDish, orderQuantity, tempSelections,
  totalAmount, cartCount,
  addToCart, closeModal, openCartModal, closeCartModal, confirmOrder, removeFromCart, increaseQuantity, submitOrder, initCart 
} = useCart()

// 4. 原本的生命週期還是要留著，用來啟動功能
onMounted(() => {
  fetchMenu() // 啟動抓菜單
  initCart()  // 啟動讀取舊購物車
})

// 5. 統一管理彈窗開啟時的背景滾動鎖定 (這段留在 App.vue 比較好，因為它跟 body 樣式有關)
watch([isModalOpen, isCartModalOpen], ([modal1, modal2]) => {
  document.body.style.overflow = (modal1 || modal2) ? 'hidden' : ''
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

    <div v-if="cartCount > 0" class="cart-fab" @click="openCartModal" style="cursor: pointer;">
      <div class="cart-info">
          <span class="cart-badge">{{ cartCount }}</span>
          <span class="cart-total">總計 ${{ totalAmount }}</span>
      </div>
      <button class="btn-checkout">查看訂單</button>
    </div>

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
              <button class="qty-btn" @click="orderQuantity++">+</button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-confirm" @click="confirmOrder">確認加入購物車</button>
        </div>
      </div>
    </div>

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
/* 這裡保留你原本的 CSS 樣式即可 */
</style>

<style>
/* 全域設定保持在 App.vue 最下方 */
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