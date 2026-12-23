<script setup>
import { onMounted, onUnmounted, watch, ref } from 'vue'
import { useMenu } from './js/useMenu.js'
import { useCart } from './js/useCart.js'
import { useAdmin } from './js/useAdmin.js'
import { useBanner } from './js/useBanner.js'
import { useHistory } from './js/useHistory.js'
import { useOrders } from './js/useOrders.js'

// --- 頁面切換 ---
const currentView = ref('menu') // 'menu' 或 'admin'

// --- 菜單 ---
const { menuData, activeCategory, fetchMenu, scrollToCategory } = useMenu()

// --- 購物車 ---
const {
  cart, isModalOpen, isCartModalOpen, selectedDish, orderQuantity, tempSelections,
  totalAmount, cartCount,
  addToCart, closeModal, openCartModal, closeCartModal, confirmOrder, removeFromCart, increaseQuantity, submitOrder, initCart
} = useCart()

// --- 管理後台 ---
const {
  newDish, categoryList, isUploading, fetchCategories, uploadImage, addDish, updateDish, deleteDish,
  addOptionGroup, removeOptionGroup, addOptionValue, removeOptionValue,
  reorderCategories, reorderDishes
} = useAdmin()

// --- 橫幅公告／留言板 ---
const {
  shopInfo, editShopInfo, resetEditShopInfo,
  addMessage, removeMessage, saveShopInfo, handleBannerImageUpload
} = useBanner(uploadImage)

// --- 歷史紀錄（上一步 / 下一步 / 一鍵儲存） ---
const {
  modifiedDishIds, historyStack, historyIndex, hasUnsavedChanges, isSavingAll,
  initHistory, recordHistory, checkDirty, undo, redo, saveAllChanges, markDishSaved
} = useHistory({
  currentView,
  shopInfo,
  editShopInfo,
  menuData,
  updateDish,
  saveShopInfo
})

// --- 即時訂單（後台用） ---
const {
  orders, orderSteps, isLoadingOrders, fetchOrders,
  startPreparing, askConfirm, cancelConfirm, acceptOrder,
  startPolling, stopPolling
} = useOrders()

// 只有在進入後台時才開始每 5 秒抓一次新訂單，切回點餐頁或離開時停止
// 只有在進入「接單系統」畫面時才開始每 5 秒抓一次新訂單，切回其他頁或離開時停止
watch(currentView, (view) => {
  if (view === 'orders') {
    startPolling(5000)
  } else {
    stopPolling()
  }
})

// --- 分類內嵌新增表單 ---
const expandedCategoryId = ref(null)
const toggleAddForm = (categoryId) => {
  if (expandedCategoryId.value === categoryId) {
    expandedCategoryId.value = null
  } else {
    expandedCategoryId.value = categoryId
    newDish.value = { name: '', price: '', category_id: categoryId, note: '', image_url: '', options: [] }
  }
}

// --- 登入彈窗 ---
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
      resetEditShopInfo()
      fetchMenu().then(() => {
        initHistory()
      })
      fetchCategories()
    }
  } catch (err) {
    loginError.value = '帳號或密碼錯誤，請再試一次。'
  }
}

const handleLogout = () => {
  localStorage.removeItem('nya_token')
  currentView.value = 'menu'
}

// --- 後台餐點操作轉接 ---
const handleImageUpload = (e, targetDish = null) => {
  const file = e.target.files[0]
  if (file) uploadImage(file, targetDish)
}

const handleAdd = async () => {
  await addDish(() => {
    fetchMenu().then(() => {
      initHistory()
    })
    expandedCategoryId.value = null
  })
}

const handleUpdate = async (dish) => {
  const ok = await updateDish(dish)
  if (ok) markDishSaved(dish)
}

const handleDelete = async (dishId) => {
  await deleteDish(dishId, () => {
    fetchMenu().then(() => {
      initHistory()
    })
  })
}

// --- 分類拖曳排序（管理後台 nav）---
const draggedCatIndex = ref(null)
const dragOverCatIndex = ref(null)

const onCatDragStart = (index) => {
  draggedCatIndex.value = index
}
const onCatDragEnter = (index) => {
  dragOverCatIndex.value = index
}
const onCatDragEnd = () => {
  draggedCatIndex.value = null
  dragOverCatIndex.value = null
}
const onCatDrop = async (index) => {
  if (draggedCatIndex.value === null || draggedCatIndex.value === index) {
    onCatDragEnd()
    return
  }
  const newData = [...menuData.value]
  const [moved] = newData.splice(draggedCatIndex.value, 1)
  newData.splice(index, 0, moved)
  menuData.value = newData
  onCatDragEnd()
  recordHistory()

  const orderIds = newData.map(g => g.dishes[0]?.category_id).filter(Boolean)
  if (orderIds.length > 0) await reorderCategories(orderIds)
}

// --- 餐點拖曳排序（同分類內）---
const draggedDish = ref({ groupIndex: null, dishIndex: null })
const dragOverDish = ref({ groupIndex: null, dishIndex: null })

const onDishDragStart = (groupIndex, dishIndex) => {
  draggedDish.value = { groupIndex, dishIndex }
}
const onDishDragEnter = (groupIndex, dishIndex) => {
  if (draggedDish.value.groupIndex === groupIndex) {
    dragOverDish.value = { groupIndex, dishIndex }
  }
}
const onDishDragEnd = () => {
  draggedDish.value = { groupIndex: null, dishIndex: null }
  dragOverDish.value = { groupIndex: null, dishIndex: null }
}
const onDishDrop = async (groupIndex, dishIndex) => {
  if (draggedDish.value.groupIndex !== groupIndex || draggedDish.value.dishIndex === null) {
    onDishDragEnd()
    return
  }
  if (draggedDish.value.dishIndex === dishIndex) {
    onDishDragEnd()
    return
  }

  const group = menuData.value[groupIndex]
  const dishes = [...group.dishes]
  const [moved] = dishes.splice(draggedDish.value.dishIndex, 1)
  dishes.splice(dishIndex, 0, moved)
  group.dishes = dishes
  onDishDragEnd()
  recordHistory()

  const orderIds = dishes.map(d => d.id)
  await reorderDishes(orderIds)
}

let oldCatName = ''

const saveCategoryName = async (group) => {
  const newName = group.name.trim()
  // 沒改名字或清空了，就恢復原狀不打 API
  if (!newName || newName === oldCatName) {
    group.name = oldCatName
    return
  }
  const catId = group.dishes[0]?.category_id
  if (!catId) return

  const ok = await updateCategoryName(catId, newName)
  if (ok) {
    if (activeCategory.value === oldCatName) activeCategory.value = newName
    oldCatName = newName
  } else {
    group.name = oldCatName // 失敗就改回原本的名字
  }
}

const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  })
}

// --- 生命週期 ---
onMounted(() => {
  fetchMenu()
  initCart()
})

onUnmounted(() => {
  stopPolling()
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
          <span class="brand-text">喵子食堂1215</span>
        </a>
        <nav class="header-menu">
          <ul class="header-nav">
            <li v-if="currentView === 'menu'">
              <a href="#" class="header-link" @click="handleLoginClick">登入</a>
            </li>
            <template v-else>
            <li>
             <a
               href="#"
                class="header-link"
                @click.prevent="currentView = currentView === 'orders' ? 'admin' : 'orders'"
                >
               {{ currentView === 'orders' ? '管理後台' : '接單系統' }}
                 </a>
                              </li>
                                     <li>
                                  <a href="#" class="header-link" @click="handleLogout">登出</a>
                                           </li>
                                </template>
          </ul>
        </nav>
      </div>
    </header>

    <!-- 顧客點餐頁 -->
    <main v-if="currentView === 'menu'" class="main-content">
      <section
        class="shop-banner"
        :style="{ backgroundImage: 'url(' + (shopInfo.banner_url || '/images/banner.jpg') + ')' }"
      >
        <div class="banner-overlay">
          <div class="banner-info">
            <h1 v-if="shopInfo.title?.trim()" class="shop-title">
              {{ shopInfo.title }}
            </h1>
            <p
              v-for="msg in shopInfo.messages"
              :key="msg.id"
              class="shop-desc"
              :style="{ color: msg.color, fontSize: msg.size + 'px' }"
            >
              {{ msg.text?.trim() ? msg.text : '\u00A0' }}
            </p>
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
      <!-- 後台橫幅即時預覽（支援自訂背景照片） -->
      <section
        class="shop-banner"
        :style="{ backgroundImage: 'url(' + (editShopInfo.banner_url || '/images/banner.jpg') + ')' }"
      >
        <div class="banner-overlay">
          <div class="banner-info">
            <h1 v-if="editShopInfo.title?.trim()" class="shop-title">
              {{ editShopInfo.title }}
            </h1>
            <p
              v-for="msg in editShopInfo.messages"
              :key="msg.id"
              class="shop-desc"
              :style="{ color: msg.color, fontSize: msg.size + 'px' }"
            >
              {{ msg.text?.trim() ? msg.text : '\u00A0' }}
            </p>
          </div>
        </div>
      </section>

      <!-- 統一吸頂容器：包含分類導覽列與操作工具列 -->
      <div class="admin-sticky-header">
        <!-- 管理後台 nav：可拖曳排序分類 -->
        <nav class="category-nav" style="position: static;">
          <div class="container nav-scroll-wrapper">
            <button
              v-for="(group, index) in menuData" :key="group.name"
              :class="['nav-item', 'nav-item-draggable', {
                active: activeCategory === group.name,
                'drag-over': dragOverCatIndex === index && draggedCatIndex !== index
              }]"
              draggable="true"
              @click="scrollToCategory(group.name, true)"
              @dragstart="onCatDragStart(index)"
              @dragenter.prevent="onCatDragEnter(index)"
              @dragover.prevent
              @drop="onCatDrop(index)"
              @dragend="onCatDragEnd"
              title="拖曳調整分類順序"
            >
              <span class="drag-dots">⠿</span>{{ group.name }}
            </button>
          </div>
        </nav>

        <!-- 後台編輯控制工具列 Nav（回到上一步 / 下一步 / 回頂端 / 一鍵儲存） -->
        <nav class="admin-action-nav">
          <div class="container admin-action-wrapper">
            <div class="history-btn-group">
              <button
                type="button"
                class="btn-history"
                :disabled="historyIndex <= 0"
                @click="undo"
                title="回到上一步"
              >
                ↶ 上一步
              </button>
              <button
                type="button"
                class="btn-history"
                :disabled="historyIndex >= historyStack.length - 1"
                @click="redo"
                title="重做下一步"
              >
                ↷ 下一步
              </button>
              <button
                type="button"
                class="btn-history"
                @click="scrollToTop"
                title="回到頁面頂端"
              >
                ↑ 回頂端
              </button>
            </div>

            <div class="save-status-group">
              <span v-if="hasUnsavedChanges" class="unsaved-hint">
                ● 尚有未儲存變更
              </span>
              <span v-else class="saved-hint">
                ✓ 所有變更已同步
              </span>
              <button
                type="button"
                class="btn-save-all"
                :class="{ 'has-changes': hasUnsavedChanges }"
                :disabled="!hasUnsavedChanges || isSavingAll"
                @click="saveAllChanges"
              >
                {{ isSavingAll ? '儲存中...' : '💾 儲存全部變更' }}
              </button>
            </div>
          </div>
        </nav>
      </div>

      <div class="container admin-panel">
        <h2 style="margin-top: 20px; color: #5d4037;">🐾 店家管理後台</h2>
        <p style="color:#8d6e63; font-size:13px; margin-top:-8px;">小提示：上方分類可以直接拖曳調整順序，下方每個分類內的餐點也可以拖曳卡片左上角的「⠿」調整順序喔！</p>

      

        <!-- 橫幅留言板與圖片設定表單 -->
        <div class="admin-add-form">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
            <h3 style="color: #5d4037; margin: 0;">頂部公告與橫幅圖片設定</h3>
            <button type="button" @click="addMessage" class="btn-add-option">＋ 新增公告行</button>
          </div>

          <!-- 橫幅照片更換與預覽 -->
          <div style="margin-bottom: 16px;">
            <label class="admin-label">橫幅背景圖片</label>
            <div class="banner-image-upload-box">
              <div class="banner-img-preview-box">
                <img :src="editShopInfo.banner_url || '/images/banner.jpg'" class="banner-img-preview" />
              </div>
              <div style="display: flex; gap: 8px; align-items: center;">
                <label class="btn-upload" :class="{ uploading: isUploading }">
                  {{ isUploading ? '上傳中...' : '更換橫幅圖片' }}
                  <input type="file" accept="image/*" @change="handleBannerImageUpload" style="display:none;" />
                </label>
                <button
                  v-if="editShopInfo.banner_url"
                  type="button"
                  @click="editShopInfo.banner_url = ''"
                  class="btn-reset-banner"
                  title="恢復成系統預設橫幅"
                >
                  恢復預設圖片
                </button>
              </div>
            </div>
          </div>

          <div style="margin-bottom: 14px;">
            <label class="admin-label">主店名 / 主標題 *</label>
            <input v-model="editShopInfo.title" class="admin-input" placeholder="例：日式家庭料理・洋食" />
          </div>

          <label class="admin-label">公告留言清單（可分別設定顏色與大小）</label>
          <div
            v-for="(msg, idx) in editShopInfo.messages"
            :key="msg.id"
            class="banner-msg-editor"
          >
            <!-- 留言文字 -->
            <input
              v-model="msg.text"
              class="admin-input"
              placeholder="輸入公告或營業資訊..."
              style="margin: 0; flex: 1;"
            />

            <!-- 顏色選擇器 -->
            <div class="banner-ctrl-box" title="調整字體顏色">
              <span class="ctrl-label">色</span>
              <input type="color" v-model="msg.color" class="color-picker-input" />
            </div>

            <!-- 字體大小調節 (px) -->
            <div class="banner-ctrl-box" title="調整字體大小 (px)">
              <span class="ctrl-label">字級</span>
              <input
                type="number"
                v-model.number="msg.size"
                class="admin-input size-input"
                min="10"
                max="28"
              />
              <span class="ctrl-unit">px</span>
            </div>

            <!-- 刪除此行 -->
            <button type="button" @click="removeMessage(idx)" class="btn-remove">✕</button>
          </div>

          <button @click="saveShopInfo" class="btn-confirm" style="margin-top: 14px; max-width: 160px;">儲存橫幅設定</button>
        </div>

        <!-- 新增餐點表單 -->
        <div class="admin-add-form">
          <h3 style="color: #5d4037; margin-bottom: 16px;">✚ 新增餐點</h3>
          <div class="admin-form-grid">
            <div>
              <label class="admin-label">餐點名稱 *</label>
              <input v-model="newDish.name" class="admin-input" placeholder="例：日式唐揚雞" />
            </div>
            <div>
              <label class="admin-label">價格 *</label>
              <input type="number" v-model="newDish.price" class="admin-input" placeholder="例：180" />
            </div>
            <div>
              <label class="admin-label">分類 *</label>
              <select v-model="newDish.category_id" class="admin-input">
                <option value="" disabled>請選擇分類</option>
                <option v-for="cat in categoryList" :key="cat.id" :value="cat.id">{{ cat.name }}</option>
              </select>
            </div>
            <div>
              <label class="admin-label">圖片</label>
              <div class="img-upload-box">
                <img v-if="newDish.image_url" :src="newDish.image_url" class="img-preview" />
                <div v-else class="img-placeholder">尚未上傳</div>
                <label class="btn-upload" :class="{ uploading: isUploading }">
                  {{ isUploading ? '上傳中...' : '選擇圖片' }}
                  <input type="file" accept="image/*" @change="handleImageUpload" style="display:none;" />
                </label>
              </div>
            </div>
          </div>
          <div style="margin-top: 12px;">
            <label class="admin-label">備註（選填）</label>
            <textarea v-model="newDish.note" class="admin-input" placeholder="例：招牌料理，每日現做" style="height: 60px; resize: none;"></textarea>
          </div>

          <!-- 客製化選項 -->
          <div style="margin-top: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <label class="admin-label" style="margin: 0;">客製化選項（選填）</label>
              <button @click="addOptionGroup(newDish.options)" class="btn-add-option">＋ 新增選項群組</button>
            </div>
            <div v-for="(group, gIdx) in newDish.options" :key="gIdx" class="option-group-editor">
              <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                <input v-model="group.title" class="admin-input" placeholder="選項名稱（例：客製化）" style="margin: 0; flex: 1;" />
                <button @click="removeOptionGroup(newDish.options, gIdx)" class="btn-remove">✕</button>
              </div>
              <div
                v-for="(val, vIdx) in group.values" :key="vIdx"
                style="display: flex; gap: 8px; align-items: center; margin-bottom: 6px; padding-left: 12px;"
              >
                <input
                  v-model="group.values[vIdx].label"
                  class="admin-input"
                  placeholder="選項值（例：加蛋）"
                  style="margin: 0; flex: 1;"
                />
                <div class="extra-price-box">
                  <span class="extra-price-prefix">+$</span>
                  <input
                    type="number"
                    v-model.number="group.values[vIdx].extraPrice"
                    class="admin-input extra-price-input"
                    placeholder="0"
                    min="0"
                  />
                </div>
                <button @click="removeOptionValue(group, vIdx)" class="btn-remove">✕</button>
              </div>
              <button @click="addOptionValue(group)" class="btn-add-value">＋ 新增選項值</button>
            </div>
          </div>

          <button @click="handleAdd" class="btn-confirm" style="margin-top: 14px; max-width: 160px;">新增餐點</button>
        </div>

        <!-- 現有餐點列表 -->
        <div v-for="(group, groupIndex) in menuData" 
          :key="group.name" 
          :id="'cat-' + group.name" 
          class="menu-group">
          <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 4px;margin-top: 40px;">
            <input
              v-model="group.name"
              class="category-title-input"
              @focus="oldCatName = group.name"
              @blur="saveCategoryName(group)"
              @keyup.enter="$event.target.blur()"
              title="點擊即可修改分類名稱"
            />

            <button
              @click="toggleAddForm(group.dishes[0]?.category_id || group.name)"
              class="btn-add-option"
              :style="expandedCategoryId === (group.dishes[0]?.category_id || group.name) ? 'background:#e57373;' : ''"
            >
              {{ expandedCategoryId === (group.dishes[0]?.category_id || group.name) ? '✕ 收起' : '＋ 新增餐點' }}
            </button>
          </div>

          <!-- 分類內嵌新增表單 -->
          <div v-if="expandedCategoryId === (group.dishes[0]?.category_id || group.name)" class="admin-add-form" style="margin-bottom: 16px;">
            <div class="admin-form-grid">
              <div>
                <label class="admin-label">餐點名稱 *</label>
                <input v-model="newDish.name" class="admin-input" placeholder="例：日式唐揚雞" />
              </div>
              <div>
                <label class="admin-label">價格 *</label>
                <input type="number" v-model="newDish.price" class="admin-input" placeholder="例：180" />
              </div>
              <div>
                <label class="admin-label">圖片</label>
                <div class="img-upload-box">
                  <img v-if="newDish.image_url" :src="newDish.image_url" class="img-preview" />
                  <div v-else class="img-placeholder">尚未上傳</div>
                  <label class="btn-upload" :class="{ uploading: isUploading }">
                    {{ isUploading ? '上傳中...' : '選擇圖片' }}
                    <input type="file" accept="image/*" @change="handleImageUpload" style="display:none;" />
                  </label>
                </div>
              </div>
            </div>
            <div style="margin-top: 12px;">
              <label class="admin-label">備註（選填）</label>
              <textarea v-model="newDish.note" class="admin-input" placeholder="例：招牌料理，每日現做" style="height:60px; resize:none;"></textarea>
            </div>
            <div style="margin-top: 16px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                <label class="admin-label" style="margin:0;">客製化選項（選填）</label>
                <button @click="addOptionGroup(newDish.options)" class="btn-add-option">＋ 新增選項群組</button>
              </div>
              <div v-for="(optGroup, gIdx) in newDish.options" :key="gIdx" class="option-group-editor">
                <div style="display:flex; gap:8px; align-items:center; margin-bottom:8px;">
                  <input v-model="optGroup.title" class="admin-input" placeholder="選項名稱（例：客製化）" style="margin:0; flex:1;" />
                  <button @click="removeOptionGroup(newDish.options, gIdx)" class="btn-remove">✕</button>
                </div>
                <div v-for="(val, vIdx) in optGroup.values" :key="vIdx"
                  style="display:flex; gap:8px; align-items:center; margin-bottom:6px; padding-left:12px;">
                  <input v-model="optGroup.values[vIdx].label" class="admin-input" placeholder="選項值（例：加蛋）" style="margin:0; flex:1;" />
                  <div class="extra-price-box">
                    <span class="extra-price-prefix">+$</span>
                    <input type="number" v-model.number="optGroup.values[vIdx].extraPrice" class="admin-input extra-price-input" placeholder="0" min="0" />
                  </div>
                  <button @click="removeOptionValue(optGroup, vIdx)" class="btn-remove">✕</button>
                </div>
                <button @click="addOptionValue(optGroup)" class="btn-add-value">＋ 新增選項值</button>
              </div>
            </div>
            <button @click="handleAdd" class="btn-confirm" style="margin-top:14px; max-width:160px;">新增餐點</button>
          </div>

          <div class="dishes-grid">
            <div
              v-for="(dish, dishIndex) in group.dishes" :key="dish.id"
              class="dish-card"
              :class="{ 'drag-over': dragOverDish.groupIndex === groupIndex && dragOverDish.dishIndex === dishIndex && draggedDish.dishIndex !== dishIndex }"
              @dragenter.prevent="onDishDragEnter(groupIndex, dishIndex)"
              @dragover.prevent
              @drop="onDishDrop(groupIndex, dishIndex)"
            >
              <div class="dish-detail" style="width: 100%;">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
                  <span
                    class="dish-drag-handle"
                    draggable="true"
                    @dragstart="onDishDragStart(groupIndex, dishIndex)"
                    @dragend="onDishDragEnd"
                    title="拖曳調整此分類內的順序"
                  >⠿</span>
                  <span style="font-size:12px; color:#bcaaa4;">拖曳調整順序</span>
                </div>
                <div class="img-upload-box" style="margin-bottom: 8px;">
                  <img v-if="dish.image_url" :src="dish.image_url" class="img-preview" />
                  <div v-else class="img-placeholder">無圖片</div>
                  <label class="btn-upload" :class="{ uploading: isUploading }">
                    {{ isUploading ? '上傳中...' : '換圖片' }}
                    <input type="file" accept="image/*" @change="(e) => handleImageUpload(e, dish)" style="display:none;" />
                  </label>
                </div>

                <input v-model="dish.name" class="admin-input dish-name-input" placeholder="餐點名稱" @input="checkDirty(dish)" />

                <div style="display: flex; align-items: center; gap: 8px; margin: 8px 0;">
                  <span style="color: #8d6e63; font-size: 14px;">價格 $</span>
                  <input type="number" v-model="dish.price" class="admin-input" style="width: 80px;" @input="checkDirty(dish)" />
                </div>
                <textarea v-model="dish.note" class="admin-input" placeholder="餐點備註" style="height: 60px; resize: none;" @input="checkDirty(dish)"></textarea>

                <!-- 現有餐點的客製化選項編輯 -->
                <div style="margin-top: 12px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <label class="admin-label" style="margin: 0;">客製化選項</label>
                    <button @click="addOptionGroup(dish.options || (dish.options = []))" class="btn-add-option">＋ 新增群組</button>
                  </div>
                  <div v-for="(group, gIdx) in (dish.options || [])" :key="gIdx" class="option-group-editor">
                    <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 6px;">
                      <input v-model="group.title" class="admin-input" placeholder="選項名稱" style="margin: 0; flex: 1;" @input="checkDirty(dish)" />
                      <button @click="removeOptionGroup(dish.options, gIdx)" class="btn-remove">✕</button>
                    </div>
                    <div
                      v-for="(val, vIdx) in group.values" :key="vIdx"
                      style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px; padding-left: 12px;"
                    >
                      <input
                        v-model="group.values[vIdx].label"
                        class="admin-input"
                        placeholder="選項值（例：加蛋）"
                        style="margin: 0; flex: 1;"
                        @input="checkDirty(dish)"
                      />
                      <div class="extra-price-box">
                        <span class="extra-price-prefix">+$</span>
                        <input
                          type="number"
                          v-model.number="group.values[vIdx].extraPrice"
                          class="admin-input extra-price-input"
                          placeholder="0"
                          min="0"
                          @input="checkDirty(dish)"
                        />
                      </div>
                      <button @click="removeOptionValue(group, vIdx)" class="btn-remove">✕</button>
                    </div>
                    <button @click="addOptionValue(group)" class="btn-add-value">＋ 新增值</button>
                  </div>
                </div>

                <div style="display: flex; gap: 10px; margin-top: 10px;">
                  <button
                    @click="handleUpdate(dish)"
                    class="btn-confirm"
                    :style="{
                      flex: '1',
                      padding: '8px',
                      background: modifiedDishIds.has(dish.id) ? '#e65100' : '#5d4037',
                      transition: 'background 0.3s'
                    }"
                  >
                    {{ modifiedDishIds.has(dish.id) ? '⚠️ 未儲存，點我存檔！' : '儲存' }}
                  </button>
                  <button @click="handleDelete(dish.id)" style="background: #e57373; color: white; border: none; border-radius: 8px; padding: 8px 14px; cursor: pointer; font-weight: bold;">刪除</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <section class="spacer">餐點到底囉~</section>
      </div>
    </main>

    <!-- 接單系統頁面（僅保留 Header，無 Banner 與 Nav） -->
    <main v-else-if="currentView === 'orders'" class="main-content">
      <div class="container admin-panel">
        <div class="admin-add-form" style="margin-top: 20px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <h3 style="color: #5d4037; margin: 0;">🔔 待處理訂單（{{ orders.length }}）</h3>
            <button type="button" class="btn-add-option" @click="fetchOrders" :disabled="isLoadingOrders">
              {{ isLoadingOrders ? '更新中...' : '↻ 重新整理' }}
            </button>
          </div>

          <div v-if="orders.length === 0" style="color: #8d6e63; font-size: 14px; padding: 12px 0;">
            目前沒有待處理的訂單喔～
          </div>

          <div v-else style="display: flex; flex-direction: column; gap: 12px;">
            <div
              v-for="order in orders"
              :key="order.id"
              style="border: 1px solid #d7ccc8; border-radius: 10px; padding: 12px; background: #fffaf5;"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <strong style="color: #5d4037; font-size: 15px;">桌號：{{ order.table_num }}</strong>
                <span style="font-size: 12px; color: #8d6e63;">
                  {{ new Date(order.created_at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) }}
                </span>
              </div>

              <div style="font-size: 14px; color: #4e342e; margin-bottom: 8px;">
                <div v-for="(item, idx) in order.items" :key="idx" style="margin-bottom: 4px;">
                  • {{ item.name }} x {{ item.quantity }}（${{ item.totalPrice }}）
                  <span v-if="item.options && Object.keys(item.options).length" style="font-size: 12px; color: #8d6e63;">
                    [{{ Object.values(item.options).filter(Boolean).join(' / ') }}]
                  </span>
                </div>
              </div>

              <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px dashed #d7ccc8; padding-top: 8px;">
                <strong style="color: #e65100;">總計 ${{ order.total_amount }}</strong>

                <!-- 1. 初始狀態：接單 -->
                <button
                  v-if="!orderSteps[order.id]"
                  type="button"
                  class="btn-confirm"
                  style="width: auto; padding: 6px 16px; margin: 0;"
                  @click="startPreparing(order.id)"
                >
                  ✓ 接單
                </button>

                <!-- 2. 製作中 -->
                <button
                  v-else-if="orderSteps[order.id] === 'preparing'"
                  type="button"
                  class="btn-confirm"
                  style="width: auto; padding: 6px 16px; margin: 0; background: #e65100;"
                  @click="askConfirm(order.id)"
                >
                  製作中
                </button>

                <!-- 3. 確定完成嗎？ 是 / 否 -->
                <div v-else style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-size: 13px; color: #5d4037; font-weight: bold;">確定完成嗎？</span>
                  <button
                    type="button"
                    class="btn-confirm"
                    style="width: auto; padding: 6px 12px; margin: 0; background: #2e7d32;"
                    @click="acceptOrder(order.id)"
                  >
                    是
                  </button>
                  <button
                    type="button"
                    class="btn-confirm"
                    style="width: auto; padding: 6px 12px; margin: 0; background: #8d6e63;"
                    @click="cancelConfirm(order.id)"
                  >
                    否
                  </button>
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
                  v-for="val in group.values" :key="val.label"
                  :class="['option-btn', { active: tempSelections[group.title]?.label === val.label }]"
                  @click="tempSelections[group.title] = val"
                >
                  {{ val.label }}{{ val.extraPrice > 0 ? ` +$${val.extraPrice}` : '' }}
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
input, textarea, select { font-size: 16px !important; }
.spacer { height: 100px; display: flex; align-items: center; justify-content: center; color: #8d6e63; font-size: 14px; }
</style>