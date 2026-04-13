<script setup>
import { ref, onMounted } from 'vue'
import axios from 'axios'

const isAdmin = ref(false)
const menuData = ref([])

const fetchMenu = async () => {
  try {
    // 提醒：若要部署到手機看，記得將此 IP 改為你電腦目前的區域網 IP
    const res = await axios.get('http://172.20.10.6:3000/api/product/public-dishes')
    const list = res.data.data?.list || res.data.list || []
    
    const groups = {}
    list.forEach(item => {
      const catName = item.categories?.name || item.category || '未分類'
      if (!groups[catName]) {
        groups[catName] = { name: catName, dishes: [] }
      }
      groups[catName].dishes.push(item)
    })
    
    menuData.value = Object.values(groups)
  } catch (err) {
    console.error('抓取失敗:', err)
  }
}

onMounted(() => {
  fetchMenu()
})
</script>

<template>
  <div class="nya-app">
    <header class="main-header">
      <div class="container header-flex">
        <a class="header-brand" href="#">
          <img src="https://cnyzxlhtllbwhrdmuokd.supabase.co/storage/v1/object/public/dish-images/26597e0a-7153-42b0-a5c0-c2e33be38b7d-1766733191872.jpg" alt="Logo" class="header-logo">
          <span class="brand-text">喵子食堂</span>
        </a>

        <nav class="header-menu">
          <ul class="header-nav">
            <li><a href="#" class="header-link">菜單</a></li>
            <li><a href="#" class="header-link">登入</a></li>
            </ul>
        </nav>
      </div>
    </header>
    
    <main class="main-content">
      <section class="shop-banner">
        <div class="banner-overlay">
          <div class="container banner-info">
            <h1 class="shop-title">日式家庭料理・洋食</h1>
            <p class="shop-desc">/•᷅‎‎•᷄\୭ニャンコ食堂 營業時間：18:00-00:30/•᷅‎‎•᷄\୭</p>
            <p class="shop-desc">/•᷅‎‎•᷄\୭每週三、四公休）台南市中西區海安路一段53號/•᷅‎‎•᷄\୭</p>
            <p class="shop-desc">/•᷅‎‎•᷄\୭06-2234949（如市話故障請撥：0963782689）/•᷅‎‎•᷄\୭</p>
          </div>
        </div>
      </section>

      <div class="container">
        <section v-for="group in menuData" :key="group.name" class="menu-group">
          <h2 class="category-title">{{ group.name }}</h2>
          <div class="dishes-grid">
            <div v-for="dish in group.dishes" :key="dish.id" class="dish-card">
              <div class="dish-content">
                <span class="dish-name">{{ dish.name }}</span>
                <span class="dish-dots"></span>
                <span class="dish-price" v-if="dish.price">${{ dish.price }}</span>
              </div>
            </div>
          </div>
        </section>

        <section class="spacer section-1">
          向下捲動，Header 會隨之消失 (Absolute)
        </section>
        
        <div v-for="n in 5" :key="n" class="placeholder-box">
          這是第 {{ n }} 個佔位內容
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
/* ============================================================
   CSS 變數管理 (參考 FinMind :root 概念)
   ============================================================ */

/* ============================================================
   通用佈局
   ============================================================ */
.container {
  width: var(--container-width, 1000px);
  margin: 0 auto;
  box-sizing: border-box;
}

@media (max-width: 1000px) {
  .container {
    width: 100%;
    padding: 0 20px;
  }
}

/* ============================================================
   頂部 Header (融入 FinMind 質感)
   ============================================================ */
.main-header {
  background-color: #d7ccc8; /* 實色背景，或改用 rgba(215, 204, 200, 0.9) */
  position: sticky; 
  top: 0;
  left: 0;
  width: 100%;
  z-index: 1000;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  /* 參考 FinMind 的毛玻璃效果 (選擇性開啟) */
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
}

.header-flex {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 64px; /* 固定高度讓對齊更精美 */
}

.header-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  color: #5d4037;
  text-decoration: none;
  transition: opacity 0.2s;
}

.header-brand:hover {
  opacity: 0.8;
}

.header-logo {
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 50%;
  border: 2px solid #fff;
}

.brand-text {
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: 1px;
}

.header-nav {
  list-style: none;
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 0;
}

.header-link {
  color: #5d4037;
  text-decoration: none;
  font-size: 15px;
  font-weight: 600;
  padding: 8px 16px;
  border-radius: 4px;
  transition: all 0.3s;
}

.header-link:hover {
  background-color: rgba(93, 64, 55, 0.1);
  color: #8d6e63;
}

/* ============================================================
   形象 Banner 區
   ============================================================ */
.shop-banner {
  background-image: url('https://cnyzxlhtllbwhrdmuokd.supabase.co/storage/v1/object/public/dish-images/26597e0a-7153-42b0-a5c0-c2e33be38b7d-1767083443420.jpg');
  background-size: cover;
  background-position: center;
  height: 280px;
  width: 100%;
}

.banner-overlay {
  background: rgba(0, 0, 0, 0.45);
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.banner-info {
  text-align: center;
}

.shop-title {
  color: #fff;
  margin-bottom: 15px;
  font-size: 1.8rem;
  text-shadow: 0 2px 4px rgba(0,0,0,0.5);
}

.shop-desc {
  color: #f0f0f0;
  margin: 5px 0;
  font-size: 14px;
  font-weight: 300;
}

/* ============================================================
   主內容與菜單排版
   ============================================================ */
.main-content {
  padding-top: 64px; /* 預留 Header 的高度 */
}

.category-title {
  margin: 50px 0 20px;
  color: #5d4037;
  border-left: 5px solid #d7ccc8;
  padding-left: 15px;
  font-size: 1.5rem;
}

.dish-card {
  margin-bottom: 12px;
  padding: 10px;
  transition: background 0.2s;
}

.dish-card:hover {
  background-color: #f9f4f2;
}

.dish-content {
  display: flex;
  align-items: baseline;
  color: #5d4037;
}

.dish-name {
  font-weight: 600;
  flex-shrink: 0;
}

.dish-dots {
  flex-grow: 1;
  border-bottom: 1px dotted #ccc;
  margin: 0 10px;
  position: relative;
  top: -4px;
}

.dish-price {
  font-family: 'Roboto Mono', monospace; /* 參考 FinMind 的字體設定 */
  font-weight: 700;
}
</style>

<style>
/* 全域設定 */
body {
  margin: 0;
  padding: 0;
  overflow-x: hidden;
  background-color: #fdfcfb;
  font-family: "PingFang TC", "Microsoft JhengHei", sans-serif;
}

.spacer {
  height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  color: #8d6e63;
  background: #f9f9f9;
  border-radius: 8px;
  margin: 40px 0;
}

.placeholder-box {
  padding: 40px;
  border-bottom: 1px solid #eee;
  text-align: center;
  color: #bbb;
}
</style>