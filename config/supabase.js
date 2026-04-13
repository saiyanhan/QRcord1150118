// config/supabase.js
const { createClient } = require('@supabase/supabase-js');

// 這裡填入你圖片中的「專案網址」
const supabaseUrl = 'https://cnyzxlhtllbwhrdmuokd.supabase.co'; 

// 這裡填入你圖片中的「可發布的 API 金鑰」(anon key)
const supabaseKey = 'sb_publishable_Uf3S2FrVizkIBjTgrXL4XA_FD0kAMYe'; 

const supabase = createClient(supabaseUrl, supabaseKey);

module.exports = supabase;