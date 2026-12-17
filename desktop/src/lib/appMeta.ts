import type { AppId } from '../types';

export interface AppMeta {
  title: string;
  w: number;
  h: number;
  minW: number;
  minH: number;
  singleton: boolean;
}

export const APP_META: Record<AppId, AppMeta> = {
  welcome: { title: '欢迎使用 NOVA', w: 960, h: 704, minW: 620, minH: 480, singleton: true },
  files: { title: '文件', w: 1040, h: 660, minW: 640, minH: 420, singleton: true },
  browser: { title: 'NOVA 浏览器', w: 1180, h: 690, minW: 600, minH: 420, singleton: true },
  editor: { title: '代码编辑器', w: 1120, h: 720, minW: 580, minH: 400, singleton: true },
  terminal: { title: '终端', w: 900, h: 570, minW: 560, minH: 360, singleton: true },
  settings: { title: '系统设置', w: 940, h: 660, minW: 640, minH: 460, singleton: true },
  dsh: { title: 'DSH 启动台', w: 920, h: 660, minW: 620, minH: 460, singleton: true },
  calculator: { title: '计算器', w: 390, h: 610, minW: 320, minH: 500, singleton: true },
  image: { title: '图片查看器', w: 940, h: 680, minW: 460, minH: 360, singleton: false },
};
