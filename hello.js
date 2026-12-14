// type="module": waits for parsing, like defer
import { label } from './label.js';
const button = document.createElement('button');
button.textContent = label;
document.body.append(button);
