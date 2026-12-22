import { ref } from 'vue'

export function useBanner(uploadImageFn) {
  const defaultShopInfo = {
    title: '日式家庭料理・洋食',
    banner_url: '',
    messages: [
      { id: 1, text: '/•᷅‎‎•᷄\\୭ニャンコ食堂 營業時間：18:00-00:30/•᷅‎‎•᷄\\୭', color: '#f0f0f0', size: 12 },
      { id: 2, text: '/•᷅‎‎•᷄\\୭每週三、四公休）台南市中西區海安路一段53號/•᷅‎‎•᷄\\୭', color: '#ffffff', size: 12 },
      { id: 3, text: '/•᷅‎‎•᷄\\୭06-2234949/•᷅‎‎•᷄\\୭', color: '#ffffff', size: 13 }
    ]
  }

  const shopInfo = ref(
    JSON.parse(localStorage.getItem('nya_shop_info')) || defaultShopInfo
  )
  const editShopInfo = ref(JSON.parse(JSON.stringify(shopInfo.value)))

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

  const saveShopInfo = () => {
    shopInfo.value = JSON.parse(JSON.stringify(editShopInfo.value))
    localStorage.setItem('nya_shop_info', JSON.stringify(shopInfo.value))
    alert('橫幅與公告留言板儲存成功！喵～ฅ^•ﻌ•^ฅ')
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
    resetEditShopInfo,
    addMessage,
    removeMessage,
    saveShopInfo,
    handleBannerImageUpload
  }
}