import type { Said } from './shape.ts';

const pages = { me: '我的班次', requests: '申請', clearUp: '待釐清', payFile: '薪資檔' };
export const said: Said = {
  pages,
  look: `請開啟 Adminium，選擇「${pages.me}」。`,
  lookRequests: `請開啟 Adminium，選擇「${pages.requests}」。`,
  lookClearUp: `請開啟 Adminium，選擇「${pages.clearUp}」。`,
  lookPayFile: `請開啟 Adminium，選擇「${pages.payFile}」。`,
  paper: '負責人那裡有為您印好的班表。',
  askLead: '請和您的負責人談一談。',
  enough: `不需要這類郵件？可在 Adminium 的「${pages.me}」中，於關於您的頁面關閉。`,
  week: { subject: '您從 {{week.week_of.day_month}}開始的一週已發布', heading: '{{week.place.name}}：從 {{week.week_of.day_month}}開始的一週已發布', text: '其中有您的班次。', open: '仍有空缺' },
  changed: { subject: '您的班次有異動', heading: '您的班次有所異動', text: '請重新查看您的一週安排，不要再照舊的來。其他班次維持不變。' },
  changedSoon: { subject: '今天或明天：您的班次有異動', heading: '您接下來幾小時內的一個班次有異動', text: '請現在就查看。' },
  open: { subject: '{{offer.place.name}}有一個空班', heading: '{{offer.place.name}}還缺人', text: '這是您受過訓練的工作。如果時間合適，請表示您願意接。由負責人決定給誰。' },
  swap: { subject: '有人想和您換班', heading: '您願意換班嗎？', text: '在您和負責人都同意之前，什麼都不會改變。' },
  decide: { subject: '有一個關於班次的申請等您處理', heading: '關於 {{shift.day.day_month}}班次的申請', text: '有人想接班、讓班或換班，正在等您同意或拒絕。' },
  yes: { subject: '您的申請：同意', heading: '負責人同意了', text: '這涉及您想接、想讓或想換的一個班次。' },
  no: { subject: '您的申請：未同意', heading: '這次沒能成', text: '您的班次維持不變。' },
  missing: { subject: '您 {{stint.day.day_month}}的工時有缺', heading: '您 {{stint.day.day_month}}是幾點來、幾點走的？', text: '缺少一次上班或下班打卡。補上之前，這一天無法計入。' },
  hours: { subject: '您的工時已更改', heading: '負責人更改了您的工時', text: '更改前、更改後和原因都並排列在那裡。不對嗎？請說出來。' },
  hoursNo: { subject: '您的更正沒有被採用', heading: '您的工時維持原樣', text: '負責人沒有採用您提出的一項更正，原因寫在旁邊。' },
  clearUp: { subject: '班次中待釐清的事項', heading: '以下事項等負責的人處理', text: '涉及您本人的，由其他人決定。', missing: '工時有缺', corrections: '一項待查看的更正', requests: '一個關於班次的申請', look: '一段待查看的工時', unclocked: '一個沒有人打卡的班次', weeks: '有一週的工時還沒有核准' },
  payFile: { subject: '薪資檔已產生', heading: '薪資檔已產生', text: '檔案沒有附上，因為其中有所有人的工時。', file: '{{row.from_day}}至 {{row.to_day}}' },
};
