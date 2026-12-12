import './styles.css';
import { RipplerApp } from './ui/App';

const root = document.getElementById('app');
if (root) {
  new RipplerApp(root);
}
