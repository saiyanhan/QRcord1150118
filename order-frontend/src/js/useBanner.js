import { ref } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`

export function useBanner(uploadImageFn) {
  // 從網址抓取 ?shop=xxx，沒帶就預設 meowzi
  const params = new URLSearchParams(window.location.search)
  const shopSlug = params.get('shop') || 'meowzi'

  const defaultShopInfo = {
    slug: shopSlug,
    title: '日式家庭料理・洋食',
    titleColor: '#ffffff', // 新增：標題預設顏色
    titleSize: 32,         // 新增：標題預設字體大小 (px)
    banner_url: '',
    messages: [
      { id: 1, text: '/•᷅‎‎•᷄\\୭ニャンコ食堂 營業時間：18:00-00:30/•᷅‎‎•᷄\\୭', color: '#f0f0f0', size: 12 },
      { id: 2, text: '/•᷅‎‎•᷄\\୭每週三、四公休）台南市中西區海安路一段53號/•᷅‎‎•᷄\\୭', color: '#ffffff', size: 12 },
      { id: 3, text: '/•᷅‎‎•᷄\\୭06-2234949/•᷅‎‎•᷄\\୭', color: '#ffffff', size: 13 }
    ]
  }

  const shopInfo = ref(JSON.parse(JSON.stringify(defaultShopInfo)))
  const editShopInfo = ref(JSON.parse(JSON.stringify(defaultShopInfo)))

  // 從 Supabase (透過 Koa API) 讀取最新橫幅設定
  const fetchShopInfo = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/merchant/shop-info`, {
        params: { shop: shopSlug }
      })
      const data = res.data?.data
      if (data && (data.title || data.banner_url || Array.isArray(data.messages))) {
        shopInfo.value = {
          slug: data.slug || shopSlug,
          title: data.title ?? defaultShopInfo.title,
          titleColor: data.titleColor ?? defaultShopInfo.titleColor, // 新增
          titleSize: data.titleSize ?? defaultShopInfo.titleSize,    // 新增
          banner_url: data.banner_url ?? '',
          messages: Array.isArray(data.messages) && data.messages.length > 0
            ? data.messages
            : defaultShopInfo.messages
        }
        editShopInfo.value = JSON.parse(JSON.stringify(shopInfo.value))
      }
    } catch (err) {
      console.error('讀取橫幅設定失敗:', err)
    }
  }

  // 一進來就自動拉取最新資料
  fetchShopInfo()

  const resetEditShopInfo = () => {
    editShopInfo.value = JSON.parse(JSON.stringify(shopInfo.value))
  }

  const addMessage = () => {
    editShopInfo.value.messages.push({
      id: Date.now(),
      text: '',
      color: '#ffffff',
      size: 13
    })
  }

  const removeMessage = (index) => {
    if (editShopInfo.value.messages.length <= 1) {
      alert('至少保留一則公告留言！')
      return
    }
    editShopInfo.value.messages.splice(index, 1)
  }

  // 儲存到 Supabase (透過 Koa POST /api/merchant/shop-info)
  const saveShopInfo = async () => {
    try {
      const token = localStorage.getItem('nya_token') // 已統一改成nya_token
      const payload = {
        slug: shopSlug,
        title: editShopInfo.value.title,
        titleColor: editShopInfo.value.titleColor, // 新增
        titleSize: editShopInfo.value.titleSize,   // 新增
        banner_url: editShopInfo.value.banner_url,
        messages: editShopInfo.value.messages
      }

      const res = await axios.post(`${API_BASE}/api/merchant/shop-info`, payload, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      })

      const saved = res.data?.data
      if (saved) {
        shopInfo.value = {
          slug: saved.slug || shopSlug,
          title: saved.title ?? payload.title,
          titleColor: saved.titleColor ?? payload.titleColor, // 新增
          titleSize: saved.titleSize ?? payload.titleSize,    // 新增
          banner_url: saved.banner_url ?? payload.banner_url,
          messages: Array.isArray(saved.messages) ? saved.messages : payload.messages
        }
        editShopInfo.value = JSON.parse(JSON.stringify(shopInfo.value))
      } else {
        shopInfo.value = JSON.parse(JSON.stringify(editShopInfo.value))
      }

      alert('橫幅與公告留言板儲存成功！喵～ฅ^•ﻌ•^ฅ')
    } catch (err) {
      console.error('儲存橫幅設定失敗:', err)
      alert('儲存失敗，請確認是否已登入或後端是否啟動：' + (err.response?.data?.msg || err.message))
    }
  }

  const handleBannerImageUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const dummyTarget = { image_url: '' }
    await uploadImageFn(file, dummyTarget)
    if (dummyTarget.image_url) {
      editShopInfo.value.banner_url = dummyTarget.image_url
    }
  }

  return {
    shopInfo,
    editShopInfo,
    fetchShopInfo,
    resetEditShopInfo,
    addMessage,
    removeMessage,
    saveShopInfo,
    handleBannerImageUpload
  }
}