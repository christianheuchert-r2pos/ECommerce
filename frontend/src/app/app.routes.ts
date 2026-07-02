import { Routes } from '@angular/router';
import { adminGuard } from './core/admin.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./shop/shop-layout').then((m) => m.ShopLayout),
    children: [
      { path: '', loadComponent: () => import('./shop/home').then((m) => m.Home) },
      { path: 'products', loadComponent: () => import('./shop/product-list').then((m) => m.ProductList) },
      { path: 'product/:slug', loadComponent: () => import('./shop/product-detail').then((m) => m.ProductDetail) },
      { path: 'cart', loadComponent: () => import('./shop/cart').then((m) => m.Cart) },
      { path: 'checkout', loadComponent: () => import('./shop/checkout').then((m) => m.Checkout) },
      { path: 'order/:token', loadComponent: () => import('./shop/order-confirmation').then((m) => m.OrderConfirmation) },
    ],
  },
  {
    path: 'admin/login',
    loadComponent: () => import('./admin/login').then((m) => m.AdminLogin),
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./admin/admin-layout').then((m) => m.AdminLayout),
    children: [
      { path: '', redirectTo: 'products', pathMatch: 'full' },
      { path: 'products', loadComponent: () => import('./admin/admin-products').then((m) => m.AdminProducts) },
      { path: 'products/new', loadComponent: () => import('./admin/admin-product-edit').then((m) => m.AdminProductEdit) },
      { path: 'products/:id', loadComponent: () => import('./admin/admin-product-edit').then((m) => m.AdminProductEdit) },
      { path: 'categories', loadComponent: () => import('./admin/admin-categories').then((m) => m.AdminCategories) },
      { path: 'orders', loadComponent: () => import('./admin/admin-orders').then((m) => m.AdminOrders) },
    ],
  },
  { path: '**', redirectTo: '' },
];
