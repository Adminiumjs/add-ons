import type { Said } from './shape.ts';

const pages = { me: '我的班次', requests: '申请', clearUp: '待核实', payFile: '薪资文件' };
export const said: Said = {
  pages,
  look: `请打开 Adminium，选择“${pages.me}”。`,
  lookRequests: `请打开 Adminium，选择“${pages.requests}”。`,
  lookClearUp: `请打开 Adminium，选择“${pages.clearUp}”。`,
  lookPayFile: `请打开 Adminium，选择“${pages.payFile}”。`,
  paper: '负责人那里有为您打印的班次表。',
  askLead: '请和您的负责人谈一谈。',
  enough: `不需要这类邮件？可在 Adminium 的“${pages.me}”中，在关于您的页面里关闭。`,
  week: { subject: '您从 {{week.week_of.day_month}}开始的一周已发布', heading: '{{week.place.name}}：从 {{week.week_of.day_month}}开始的一周已发布', text: '其中有您的班次。', open: '仍然空缺' },
  changed: { subject: '您的班次有变动', heading: '您的班次有所变动', text: '请重新查看您的一周安排，不要再按旧的来。其他班次保持不变。' },
  changedSoon: { subject: '今天或明天：您的班次有变动', heading: '您接下来几小时内的一个班次有变动', text: '请现在就查看。' },
  open: { subject: '{{place.name}}有一个空缺班次', heading: '{{place.name}}还缺人', text: '这是您受过培训的工作。如果时间合适，请表示您愿意接。由负责人决定给谁。' },
  swap: { subject: '有人想和您换班', heading: '您愿意换班吗？', text: '在您和负责人都同意之前，什么都不会改变。' },
  decide: { subject: '有一个关于班次的申请等您处理', heading: '关于 {{shift.day.day_month}}班次的申请', text: '有人想接班、让班或换班，正在等您同意或拒绝。' },
  yes: { subject: '您的申请：同意', heading: '负责人同意了', text: '这涉及您想接、想让或想换的一个班次。' },
  no: { subject: '您的申请：未同意', heading: '这次没能成', text: '您的班次保持不变。' },
  missing: { subject: '您 {{stint.day.day_month}}的工时有缺', heading: '您 {{stint.day.day_month}}是几点来、几点走的？', text: '缺少一次上班或下班打卡。补上之前，这一天无法计入。' },
  hours: { subject: '您的工时已更改', heading: '负责人更改了您的工时', text: '更改前、更改后和原因都并排列在那里。不对吗？请说出来。' },
  hoursNo: { subject: '您的更正没有被采纳', heading: '您的工时保持原样', text: '负责人没有采纳您提出的一项更正，原因写在旁边。' },
  clearUp: { subject: '班次中待核实的事项', heading: '以下事项等负责的人处理', text: '涉及您本人的，由其他人决定。', missing: '工时有缺', corrections: '一项待查看的更正', requests: '一个关于班次的申请', swaps: '双方都已同意的换班' },
  payFile: { subject: '薪资文件已生成', heading: '薪资文件已生成', text: '文件没有附上，因为其中有所有人的工时。', file: '{{row.from_day}}至 {{row.to_day}}' },
};
