import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import zhCn from 'element-plus/es/locale/lang/zh-cn';

// 1. 严格按层注入样式（纯 .css.js，零独立 .css 文件）：base-reset -> element-plus-base -> clay-format-style
import { initGlobalStyles } from './styles/global.css.js';
initGlobalStyles();

// 2. 初始化 Clay Engine 运行时总线与全局配置
import { initClayBus } from './engine/bus.js';
initClayBus();

import App from './App.vue';
import { router } from './router/index.js';

const app = createApp(App);
app.use(ElementPlus, { locale: zhCn });
app.use(router);
app.mount('#app');
