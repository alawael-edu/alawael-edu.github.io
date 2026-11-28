// إعدادات المنصة: الملف الوحيد اللي محتاج تعدّله قبل الرفع.
// القيمتين الأولانيين من: Supabase Dashboard > Project Settings > API
window.EDU_CONFIG = {
  SUPABASE_URL: 'https://czfsmdwonfhbpljfqqdi.supabase.co',            // مثال: https://abcdefgh.supabase.co
  SUPABASE_ANON_KEY: 'sb_publishable_imzoUv5b759nAR6gtxC2kg_e0wakMw1',  // المفتاح العام (anon / publishable) مش السري

  // اسم المنصة اللي بيظهر فوق في كل الصفحات
  PLATFORM_NAME: 'منصة الأوائل التعليمية الشاملة',

  // اسم مصمم المنصة (بيظهر في القائمة الجانبية وتحت في "من نحن")
  DESIGNER: 'محمد السيد',

  // الطالب اللي بيسجل برقم موبايل بيتعمله إيميل داخلي بالشكل: الرقم@الدومين ده
  // (مفيش رسايل بتتبعت عليه). سيبه زي ما هو إلا لو Supabase رفضه.
  PHONE_EMAIL_DOMAIN: 'phone.edu-platform.example',

  // بيانات التواصل للمدرسين اللي عايزين يشتركوا في المنصة (بتظهر في الصفحة الرئيسية).
  // أي خانة تسيبها فاضية مش هتظهر.
  CONTACT: {
    PHONE: '01032186797',        // رقم للاتصال، مثال: 01012345678
    WHATSAPP: '01205707289',     // رقم واتساب، مثال: 01012345678
    FACEBOOK: 'https://www.facebook.com/share/1DtCfuMg7X/',     // لينك الصفحة كامل
    YOUTUBE: '',
    TIKTOK: '',
    INSTAGRAM: '',
    TELEGRAM: ''
  }
};
