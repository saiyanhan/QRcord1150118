import { ref, computed, watch } from 'vue'

export function useHistory({ currentView, shopInfo, editShopInfo, menuData, updateDish, saveShopInfo }) {
  const modifiedDishIds = ref(new Set())
  const dishSnapshots = ref({})
  const historyStack = ref([])
  const historyIndex = ref(-1)
  const isTimeTraveling = ref(false)

  const snapshotDishes = () => {
    const snapshots = {}
    menuData.value.forEach(group => {
      group.dishes.forEach(dish => {
        snapshots[dish.id] = JSON.stringify({
          name: dish.name,
          price: dish.price,
          note: dish.note,
          image_url: dish.image_url,
          options: dish.options
        })
      })
    })
    dishSnapshots.value = snapshots
  }

  const captureState = () => JSON.stringify({
    shopInfo: editShopInfo.value,
    menuData: menuData.value
  })

  const recordHistory = () => {
    if (isTimeTraveling.value) return
    const current = captureState()
    if (historyIndex.value >= 0 && historyStack.value[historyIndex.value] === current) return

    const nextStack = historyStack.value.slice(0, historyIndex.value + 1)
    nextStack.push(current)
    if (nextStack.length > 30) nextStack.shift()

    historyStack.value = nextStack
    historyIndex.value = nextStack.length - 1
  }

  const initHistory = () => {
    snapshotDishes()
    historyStack.value = [captureState()]
    historyIndex.value = 0
  }

  const recalculateDirtyDishes = () => {
    const newSet = new Set()
    menuData.value.forEach(group => {
      group.dishes.forEach(dish => {
        const current = JSON.stringify({
          name: dish.name,
          price: dish.price,
          note: dish.note,
          image_url: dish.image_url,
          options: dish.options
        })
        if (dishSnapshots.value[dish.id] && current !== dishSnapshots.value[dish.id]) {
          newSet.add(dish.id)
        }
      })
    })
    modifiedDishIds.value = newSet
  }

  const checkDirty = (dish) => {
    recalculateDirtyDishes()
  }

  const undo = () => {
    if (historyIndex.value <= 0) return
    isTimeTraveling.value = true
    historyIndex.value -= 1
    const snapshot = JSON.parse(historyStack.value[historyIndex.value])
    editShopInfo.value = snapshot.shopInfo
    menuData.value = snapshot.menuData
    recalculateDirtyDishes()
    setTimeout(() => { isTimeTraveling.value = false }, 0)
  }

  const redo = () => {
    if (historyIndex.value >= historyStack.value.length - 1) return
    isTimeTraveling.value = true
    historyIndex.value += 1
    const snapshot = JSON.parse(historyStack.value[historyIndex.value])
    editShopInfo.value = snapshot.shopInfo
    menuData.value = snapshot.menuData
    recalculateDirtyDishes()
    setTimeout(() => { isTimeTraveling.value = false }, 0)
  }

  let historyTimer = null
  watch([editShopInfo, menuData], () => {
    if (currentView.value !== 'admin' || isTimeTraveling.value) return
    recalculateDirtyDishes()
    clearTimeout(historyTimer)
    historyTimer = setTimeout(() => {
      recordHistory()
    }, 400)
  }, { deep: true })

  const hasUnsavedChanges = computed(() => {
    const bannerChanged = JSON.stringify(editShopInfo.value) !== JSON.stringify(shopInfo.value)
    return bannerChanged || modifiedDishIds.value.size > 0
  })

  const isSavingAll = ref(false)
  const saveAllChanges = async () => {
    if (!hasUnsavedChanges.value || isSavingAll.value) return
    isSavingAll.value = true
    try {
      if (JSON.stringify(editShopInfo.value) !== JSON.stringify(shopInfo.value)) {
        if (saveShopInfo) {
          await saveShopInfo()
        } else {
          shopInfo.value = JSON.parse(JSON.stringify(editShopInfo.value))
        }
      }

      const dirtyIds = Array.from(modifiedDishIds.value)
      if (dirtyIds.length > 0) {
        const allDishes = menuData.value.flatMap(g => g.dishes)
        const dishesToSave = allDishes.filter(d => dirtyIds.includes(d.id))

        for (const dish of dishesToSave) {
          await updateDish(dish)
          dishSnapshots.value[dish.id] = JSON.stringify({
            name: dish.name,
            price: dish.price,
            note: dish.note,
            image_url: dish.image_url,
            options: dish.options
          })
        }
        modifiedDishIds.value = new Set()
      }

      alert('所有變更已全部儲存成功！喵～ฅ^•ﻌ•^ฅ')
    } catch (err) {
      alert('部分項目儲存失敗，請檢查連線後再試。')
    } finally {
      isSavingAll.value = false
    }
  }

  const markDishSaved = (dish) => {
    dishSnapshots.value[dish.id] = JSON.stringify({
      name: dish.name,
      price: dish.price,
      note: dish.note,
      image_url: dish.image_url,
      options: dish.options
    })
    modifiedDishIds.value.delete(dish.id)
    modifiedDishIds.value = new Set(modifiedDishIds.value)
  }

  return {
    modifiedDishIds,
    historyStack,
    historyIndex,
    hasUnsavedChanges,
    isSavingAll,
    initHistory,
    recordHistory,
    checkDirty,
    undo,
    redo,
    saveAllChanges,
    markDishSaved
  }
}