import type { Said } from './shape.ts';

const pages = { me: 'وردياتي', requests: 'الطلبات', clearUp: 'بانتظار التوضيح', payFile: 'ملف الرواتب' };
export const said: Said = {
  pages,
  look: `يُرجى فتح Adminium واختيار «${pages.me}».`,
  lookRequests: `يُرجى فتح Adminium واختيار «${pages.requests}».`,
  lookClearUp: `يُرجى فتح Adminium واختيار «${pages.clearUp}».`,
  lookPayFile: `يُرجى فتح Adminium واختيار «${pages.payFile}».`,
  paper: 'وردياتك مطبوعة على ورق لدى مشرفك.',
  askLead: 'يُرجى التحدّث مع مشرفك عن ذلك.',
  enough: `لا حاجة إلى رسائل كهذه؟ يمكن إيقافها في Adminium ضمن «${pages.me}» في الصفحة الخاصة بك.`,
  week: { subject: 'نُشر أسبوعك بدءًا من {{week.week_of.day_month}}', heading: '{{week.place.name}}: نُشر الأسبوع بدءًا من {{week.week_of.day_month}}', text: 'لديك ورديات فيه.', open: 'ما زالت شاغرة' },
  changed: { subject: 'تغيّرت وردياتك', heading: 'تغيّر شيء في وردياتك', text: 'يُرجى مراجعة أسبوعك من جديد قبل الاعتماد على القديم. وكل ما عدا ذلك باقٍ كما كان.' },
  changedSoon: { subject: 'اليوم أو غدًا: تغيّرت ورديتك', heading: 'تغيّرت إحدى وردياتك في الساعات القادمة', text: 'يُرجى الاطّلاع عليها الآن.' },
  open: { subject: 'وردية شاغرة في {{offer.place.name}}', heading: 'ما زلنا بحاجة إلى شخص في {{offer.place.name}}', text: 'إنه عمل تدرّبت عليه. إن كان الوقت مناسبًا لك فيمكنك طلبها، ومشرفك يقرّر من يأخذها.' },
  swap: { subject: 'هناك من يودّ تبديل وردية معك', heading: 'هل يناسبك تبديل وردية؟', text: 'لن يتغيّر شيء قبل موافقتك وموافقة مشرفك.' },
  decide: { subject: 'طلب بخصوص وردية بانتظارك', heading: 'طلب بخصوص وردية {{shift.day.day_month}}', text: 'هناك من يودّ أخذ وردية أو التنازل عنها أو تبديلها، وينتظر موافقتك أو رفضك.' },
  yes: { subject: 'طلبك: نعم', heading: 'وافق مشرفك', text: 'يتعلّق الأمر بوردية أردت أخذها أو التنازل عنها أو تبديلها.' },
  no: { subject: 'طلبك: لا', heading: 'لم ينجح الأمر هذه المرة', text: 'وردياتك باقية كما هي.' },
  missing: { subject: 'ساعاتك يوم {{stint.day.day_month}}: ينقصها شيء', heading: 'متى حضرت ومتى انصرفت يوم {{stint.day.day_month}}؟', text: 'ينقص تسجيل حضور أو انصراف، ولا يمكن احتساب ذلك اليوم قبل إضافته.' },
  hours: { subject: 'تغيّرت ساعاتك', heading: 'غيّر مشرفك شيئًا في ساعاتك', text: 'ستجد هناك ما كان وما صار والسبب جنبًا إلى جنب. هل هناك خطأ؟ يمكنك الإبلاغ عنه.' },
  hoursNo: { subject: 'لم يُعتمد تصحيحك', heading: 'ساعاتك باقية كما كانت', text: 'لم يعتمد مشرفك تصحيحًا طلبته، والسبب مكتوب بجانبه.' },
  clearUp: { subject: 'أمور في الورديات بانتظار التوضيح', heading: 'هذا بانتظار أحد المشرفين', text: 'ما يخصّك أنت يقرّره شخص آخر.', missing: 'ساعات ناقصة', corrections: 'تصحيح للمراجعة', requests: 'طلب بخصوص وردية', look: 'ساعات للمراجعة', unclocked: 'وردية لم يسجّلها أحد', weeks: 'ساعات أسبوع لم تُعتمد بعد' },
  payFile: { subject: 'ملف الرواتب جاهز', heading: 'ملف الرواتب جاهز', text: 'لم نرفقه لأنه يحوي ساعات الجميع.', file: 'من {{row.from_day}} إلى {{row.to_day}}' },
};
