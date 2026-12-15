import { createApp } from 'vue';
import Popup from './Popup.vue';
import popupCss from './popup.css?inline';

/**
 * 弹窗入口：扩展图标点开的关联管理页。
 * 样式和内容脚本一样以 `?inline` 打包成字符串再注入，避免额外产出 CSS 文件。
 */
const style = document.createElement('style');
style.textContent = popupCss;
document.head.appendChild(style);

createApp(Popup).mount('#app');
