import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { customRoleFormSchema } from './schemas/miscFormsSchema';
import {
  Loader2,
  Camera,
  Trash2,
  Mail,
  Phone,
  HardDrive,
  Folder,
  FolderPlus,
  Receipt,
  Save,
  Bot,
  MessageCircle,
  Send,
  Link as LinkIcon,
  Store as StoreIcon,
  Image as ImageIcon,
  Palette,
  Check,
  Pipette,
  Tag,
  DollarSign,
  Briefcase,
  Truck,
  MapPin,
  Building2,
  ExternalLink,
  LogOut,
  Facebook,
  Instagram,
  Music2,
  Plus,
  XCircle,
  GripVertical,
  Layers,
  Edit,
  X,
  User,
  Shield,
  Sliders,
  Database,
  Lock,
  Eye,
  EyeOff,
  CreditCard,
  HeartHandshake,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Calendar,
  UserPlus,
  Crosshair
} from 'lucide-react';
import Toast from './components/common/Toast';
import ConfirmDialog from './components/common/ConfirmDialog';
import ModernDateTimePicker from './components/common/ModernDateTimePicker';
import StatusDropdown from './components/common/StatusDropdown';
import Studio3DIcon from './components/common/Studio3DIcon';
import LineMultiBotManager from './components/settings/LineMultiBotManager';
import DiscordWebhookManager from './components/settings/DiscordWebhookManager';
import { useModalCloseGuard } from './hooks/useModalCloseGuard';
import { saveStaffSync, broadcastPermissionsUpdated, extractGoogleDriveFolderId, saveSettingsToSupabase } from './services/syncService';
import { syncStudio3DConfigToLocalStorage } from './services/studio3dService';
import { getActiveClient } from './services/supabaseClient';
import db, { clearAllLocalDatabase } from './services/db';
import { applyThemeVariables, broadcastShopInfoSync } from './utils/themeManager';
import { parseCoordinatesFromInput, DEFAULT_FLOWER2U_HUB } from './Locations';

// Custom Social Icons
const XIcon = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const WeChatIcon = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" fill="currentColor" className={className}>
    <path d="M200.803 111.88c-24.213 1.265-45.268 8.605-62.362 25.188-17.271 16.754-25.155 37.284-23 62.734-9.464-1.172-18.084-2.462-26.753-3.192-2.994-.252-6.547.106-9.083 1.537-8.418 4.75-16.488 10.113-26.053 16.092 1.755-7.938 2.891-14.889 4.902-21.575 1.479-4.914.794-7.649-3.733-10.849-29.066-20.521-41.318-51.232-32.149-82.85 8.483-29.25 29.315-46.989 57.621-56.236 38.635-12.62 82.054.253 105.547 30.927 8.485 11.08 13.688 23.516 15.063 38.224zm-111.437-9.852c.223-5.783-4.788-10.993-10.74-11.167-6.094-.179-11.106 4.478-11.284 10.483-.18 6.086 4.475 10.963 10.613 11.119 6.085.154 11.186-4.509 11.411-10.435zm58.141-11.171c-5.974.11-11.022 5.198-10.916 11.004.109 6.018 5.061 10.726 11.204 10.652 6.159-.074 10.83-4.832 10.772-10.977-.051-6.032-4.981-10.79-11.06-10.679z"/>
    <path d="M255.201 262.83c-7.667-3.414-14.7-8.536-22.188-9.318-7.459-.779-15.3 3.524-23.104 4.322-23.771 2.432-45.067-4.193-62.627-20.432-33.397-30.89-28.625-78.254 10.014-103.568 34.341-22.498 84.704-14.998 108.916 16.219 21.129 27.24 18.646 63.4-7.148 86.284-7.464 6.623-10.15 12.073-5.361 20.804.884 1.612.985 3.653 1.498 5.689zm-87.274-84.499c4.881.005 8.9-3.815 9.085-8.636.195-5.104-3.91-9.385-9.021-9.406-5.06-.023-9.299 4.318-9.123 9.346.166 4.804 4.213 8.69 9.059 8.696zm56.261-18.022c-4.736-.033-8.76 3.844-8.953 8.629-.205 5.117 3.772 9.319 8.836 9.332 4.898.016 8.768-3.688 8.946-8.562.19-5.129-3.789-9.364-8.829-9.399z"/>
  </svg>
);

// Color and Theme Presets
const defaultThemeColors = {
  violet: { 
    label: 'Violet (ธีมหลัก #8B5CF6)', 
    main: '#8b5cf6', hover: '#7c3aed', light: '#f5f3ff', textLight: '#8b5cf6',
    gradientFrom: '#8b5cf6', gradientTo: '#7c3aed',
    shadow: 'rgba(139, 92, 246, 0.35)' 
  },
  rose: { 
    label: 'Rose', 
    main: '#e11d48', hover: '#be123c', light: '#fff1f2', textLight: '#f43f5e',
    gradientFrom: '#e11d48', gradientTo: '#db2777',
    shadow: 'rgba(225, 29, 72, 0.4)' 
  },
  emerald: { 
    label: 'Emerald', 
    main: '#059669', hover: '#047857', light: '#ecfdf5', textLight: '#10b981',
    gradientFrom: '#059669', gradientTo: '#14b8a6',
    shadow: 'rgba(5, 150, 105, 0.4)' 
  },
  blue: { 
    label: 'Blue', 
    main: '#2563eb', hover: '#1d4ed8', light: '#eff6ff', textLight: '#3b82f6',
    gradientFrom: '#2563eb', gradientTo: '#06b6d4',
    shadow: 'rgba(37, 99, 235, 0.4)' 
  },
  amber: { 
    label: 'Amber', 
    main: '#d97706', hover: '#b45309', light: '#fffbeb', textLight: '#f59e0b',
    gradientFrom: '#d97706', gradientTo: '#ea580c',
    shadow: 'rgba(217, 119, 6, 0.4)' 
  },
  slate: { 
    label: 'Slate', 
    main: '#475569', hover: '#334155', light: '#f8fafc', textLight: '#64748b',
    gradientFrom: '#475569', gradientTo: '#0f172a',
    shadow: 'rgba(71, 85, 105, 0.4)' 
  },
  indigo: { 
    label: 'Indigo', 
    main: '#4f46e5', hover: '#4338ca', light: '#eef2ff', textLight: '#6366f1',
    gradientFrom: '#4f46e5', gradientTo: '#7c3aed',
    shadow: 'rgba(79, 70, 229, 0.4)'
  },
  rainbow: { 
    label: 'Rainbow', 
    main: '#8b5cf6', hover: '#7c3aed', light: '#faf5ff', textLight: '#8b5cf6',
    gradientFrom: '#ec4899', gradientTo: '#3b82f6',
    shadow: 'rgba(139, 92, 246, 0.4)',
    isRainbow: true
  }
};

const colorPresets = [
  { name: 'Violet', value: 'bg-violet-50 text-violet-700 border-violet-100', dot: 'bg-violet-500' },
  { name: 'Rose', value: 'bg-rose-50 text-rose-700 border-rose-100', dot: 'bg-rose-500' },
  { name: 'Slate', value: 'bg-slate-50 text-slate-500 border-slate-200', dot: 'bg-slate-400' },
  { name: 'Emerald', value: 'bg-emerald-50 text-emerald-700 border-emerald-100', dot: 'bg-emerald-500' },
  { name: 'Amber', value: 'bg-amber-50 text-amber-700 border-amber-100', dot: 'bg-amber-500' },
  { name: 'Blue', value: 'bg-blue-50 text-blue-700 border-blue-100', dot: 'bg-blue-500' },
  { name: 'Indigo', value: 'bg-indigo-50 text-indigo-700 border-indigo-100', dot: 'bg-indigo-500' },
  { name: 'Orange', value: 'bg-orange-50 text-orange-700 border-orange-100', dot: 'bg-orange-500' },
];

const systemStatusTypes = [
  { value: 'completed', label: 'งานเสร็จสิ้น', color: 'text-emerald-600 bg-emerald-50' },
  { value: 'active', label: 'กำลังดำเนินการ', color: 'text-blue-600 bg-blue-50' },
  { value: 'pending', label: 'รอดำเนินการ', color: 'text-amber-600 bg-amber-50' },
  { value: 'cancelled', label: 'ยกเลิก/มีปัญหา', color: 'text-rose-600 bg-rose-50' },
  { value: 'declined', label: 'ลูกค้าไม่อนุมัติ', color: 'text-gray-600 bg-gray-50' }
];

// Default Permission Matrix
export const DEFAULT_PERMISSION_MATRIX = {
  admin: {
    label: 'แอดมิน (Admin)',
    code: '11',
    allowed_pages: ['Home', 'Calendar', 'Plans', 'Checklists', 'Tasks', 'Tutorials', 'Studio3D', 'Finance', 'Quotations', 'Inventory', 'Locations', 'Artists', 'Customers', 'Staff', 'Analytics', 'Settings'],
    can_edit_pricing: true,
    can_delete_project: true,
    can_borrow_tools: true,
    can_manage_users: true,
    can_manage_tasks: true,
    can_manage_tutorials: true
  },
  technician: {
    label: 'ช่างจัดดอกไม้ (Technician)',
    code: '21',
    allowed_pages: ['Home', 'Calendar', 'Plans', 'Checklists', 'Studio3D', 'Inventory', 'Locations', 'Artists'],
    can_edit_pricing: false,
    can_delete_project: false,
    can_borrow_tools: true,
    can_manage_users: false,
    can_manage_tasks: false,
    can_manage_tutorials: false
  },
  driver: {
    label: 'พนักงานจัดส่ง (Driver)',
    code: '31',
    allowed_pages: ['Home', 'Calendar', 'Plans', 'Checklists', 'Locations'],
    can_edit_pricing: false,
    can_delete_project: false,
    can_borrow_tools: false,
    can_manage_users: false,
    can_manage_tasks: false,
    can_manage_tutorials: false
  },
  accountant: {
    label: 'ฝ่ายบัญชี/การเงิน (Accountant)',
    code: '41',
    allowed_pages: ['Home', 'Calendar', 'Plans', 'Studio3D', 'Finance', 'Quotations', 'Customers', 'Analytics'],
    can_edit_pricing: true,
    can_delete_project: false,
    can_borrow_tools: false,
    can_manage_users: false,
    can_manage_tasks: false,
    can_manage_tutorials: false
  }
};

export const SYSTEM_MODULES = [
  { id: 'Home', label: 'หน้าหลัก (Home)', tag: 'home', desc: 'กระเป๋าค่าจ้างส่วนตัว ลงเวลาเข้า-ออกงาน และสรุปงานของตนเอง' },
  { id: 'Calendar', label: 'ปฏิทิน & คิวงาน (Calendar)', tag: 'calendar', desc: 'ตารางคิวงานจัดดอกไม้ ส่งมอบ นัดหมาย' },
  { id: 'Plans', label: 'แผนงาน & โปรเจกต์ (Plans)', tag: 'plans', desc: 'การจัดการโปรเจกต์ สเปกจัดฉาก ช่างหน้างาน' },
  { id: 'Checklists', label: 'เช็กลิสต์เตรียมงาน (Checklists)', tag: 'checklists', desc: 'รายการเตรียมชิ้นงาน แยกพับธนบัตร และสแกนยืมเครื่องมือไปหน้างาน' },
  { id: 'Tasks', label: 'งาน & มอบหมายงาน (Tasks)', tag: 'tasks', desc: 'รับงาน ส่งตรวจงาน ดูงานว่าง และตรวจติดตามงานทีม' },
  { id: 'Tutorials', label: 'สินค้าและวิธีทำ (Products & Tutorials)', tag: 'tutorials', desc: 'จัดการสินค้า ชุดประกอบ รายการย่อย คู่มือวิธีทำ และค่าตอบแทนมาตรฐาน' },
  { id: 'Finance', label: 'การเงิน & รายรับ-รายจ่าย (Finance)', tag: 'finance', desc: 'ยอดจ้าง เงินศิลปิน รายจ่ายจริง กำไรสุทธิ สลิป' },
  { id: 'Quotations', label: 'คำนวณราคา (Pricing)', tag: 'quotations', desc: 'คำนวณต้นทุนฉาก/ดอกไม้ ประเมินราคาและออกใบเสนอราคา PDF' },
  { id: 'Studio3D', label: 'สตูดิโอ 3D (Studio 3D)', tag: 'studio3d', desc: 'ออกแบบฉาก 3 มิติ เค้กเงิน ดอกไม้ คำนวณราคา และส่งออกรูป/วิดีโอ' },
  { id: 'Inventory', label: 'คลังพัสดุ & ยืม-คืน (Inventory)', tag: 'inventory', desc: 'สต็อกพัสดุ โฟม/ขาตั้ง และประวัติยืม-คืนอุปกรณ์' },
  { id: 'Locations', label: 'สถานที่จัดส่ง & นำทาง (Locations)', tag: 'location', desc: 'พิกัดส่งลูกค้า จุดโหลดของ Loading Dock เบอร์ รปภ.' },
  { id: 'Artists', label: 'ข้อมูลศิลปิน (Artists)', tag: 'artists', desc: 'ทำเนียบศิลปิน ดอกไม้ที่ชอบ ยอดซัพพอร์ตสะสม' },
  { id: 'Customers', label: 'ข้อมูลลูกค้า (Customers)', tag: 'customers', desc: 'ทะเบียนลูกค้า บ้านเบสแฟนคลับ VIP และยอดซื้อ' },
  { id: 'Staff', label: 'พนักงาน & ทีมงาน (Staff)', tag: 'staff', desc: 'บัญชีพนักงาน รหัสพนักงาน เบอร์โทร และสิทธิ์' },
  { id: 'Analytics', label: 'วิเคราะห์ธุรกิจ (Analytics)', tag: 'analytics', desc: 'กราฟรายได้ ยอดขายเฉลี่ย ศิลปินยอดนิยม' },
  { id: 'Settings', label: 'ตั้งค่าระบบ (Settings)', tag: 'settings', desc: 'ข้อมูลร้าน โลโก้ บอท และกำหนดสิทธิ์' }
];

export const ACTION_PERMISSIONS = [
  { key: 'can_edit_pricing', label: 'แก้ไขราคา & ต้นทุน (Pricing/Quotes)', desc: 'อนุญาตให้กำหนดราคาขาย ปรับต้นทุน และแก้อัตรากำไร' },
  { key: 'can_delete_project', label: 'ลบโปรเจกต์งาน (Delete Projects)', desc: 'อนุญาตให้ลบงานหรือโปรเจกต์ออกจากระบบ' },
  { key: 'can_borrow_tools', label: 'เบิก-ยืมอุปกรณ์ในคลัง (Borrow Tools)', desc: 'อนุญาตให้ทำรายการยืม-คืนอุปกรณ์และพัสดุ' },
  { key: 'can_manage_users', label: 'จัดการพนักงาน & สิทธิ์ (Manage Users)', desc: 'อนุญาตให้สร้าง/แก้ไขพนักงานและเปลี่ยนสิทธิ์การใช้งาน' },
  { key: 'can_manage_tasks', label: 'จัดการงานทุกคน & ตรวจงาน (Manage Tasks)', desc: 'อนุญาตให้มอบหมายงาน ตรวจงาน อนุมัติจ่าย และดูงานของทีมทั้งหมด' },
  { key: 'can_manage_tutorials', label: 'จัดการสินค้าและวิธีทำ (Manage Products & Tutorials)', desc: 'อนุญาตให้เพิ่ม แก้ไข และลบสินค้า รายการย่อย และวิธีทำ' }
];

const SETTINGS_CATEGORIES = [
  { id: 'permissions', label: 'สิทธิ์และบทบาท', icon: Shield, desc: 'กำหนดสิทธิ์การเข้าถึงแต่ละหน้าจอของทุกตำแหน่ง' },
  { id: 'shop', label: 'ข้อมูลร้าน & แบรนด์', icon: StoreIcon, desc: 'โลโก้ ชื่อร้าน ข้อมูลติดต่อ โซเชียล และธีมสี' },
  { id: 'integrations', label: 'การเชื่อมต่อ & บอท', icon: Bot, desc: 'Google Drive, สตูดิโอ 3D, LINE Multi-Bot, Discord' },
  { id: 'options', label: 'ตัวเลือกระบบ', icon: Sliders, desc: 'หมวดหมู่งาน หมวดหมู่ค่าใช้จ่าย และสถานะงาน' },
  { id: 'database', label: 'ฐานข้อมูล & ซิงค์', icon: Database, desc: 'สถานะการเชื่อมต่อ แคชในเครื่อง และการสำรองข้อมูล' }
];

const DRIVE_FOLDER_TYPES = [
  { value: 'reference', label: 'รูปภาพอ้างอิง / รูปงาน' },
  { value: 'checklists', label: 'รูปเช็กลิสต์เตรียมงาน (แยกจากโปรเจกต์)' },
  { value: 'slips', label: 'สลิปโอนเงินลูกค้า' },
  { value: 'inventory', label: 'รูปสินค้าในคลัง' },
  { value: 'profiles', label: 'รูปโปรไฟล์พนักงาน' },
  { value: 'artists', label: 'รูปโปรไฟล์ศิลปิน' },
  { value: 'studio3d', label: 'รูป PNG & พรีวิว สตูดิโอ 3D' },
  { value: 'studio3d_music', label: 'เพลงประกอบวิดีโอ สตูดิโอ 3D' },
  { value: 'tutorials', label: 'สื่อสินค้าและวิธีทำ (รูปสินค้า รูปประกอบ & วิดีโอ)' },
  { value: 'line_bot_qr', label: 'รูป QR เพิ่มเพื่อน LINE Bot' },
  { value: 'assets', label: 'โลโก้ร้าน / ไฟล์ตกแต่ง (Assets)' },
  { value: 'custom', label: 'อื่นๆ (ยังไม่ผูกช่องทางอัปโหลด)' }
];

const ListManager = ({ title, items = [], onAdd, onDelete, placeholder, icon: Icon, onSave }) => {
  const [newItem, setNewItem] = useState('');
  
  const handleAdd = () => {
    if (newItem.trim()) {
      const newItems = [...items, newItem];
      onAdd(newItem);
      onSave(newItems);
      setNewItem('');
    }
  };

  const handleDelete = (index) => {
    const newItems = items.filter((_, i) => i !== index);
    onDelete(index);
    onSave(newItems);
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col h-full">
      <div className="flex items-center gap-2 mb-4 text-slate-800 font-bold border-b border-slate-100 pb-3">
        <div className="p-2 bg-violet-50 text-violet-600 rounded-lg">
          <Icon className="w-5 h-5" />
        </div>
        {title}
      </div>
      <div className="flex gap-2 mb-4">
        <input
          type="text"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all font-medium"
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAdd();
          }}
        />
        <button
          onClick={handleAdd}
          className="p-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-xl shadow-md shadow-violet-200/50 transition cursor-pointer active:scale-95"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar max-h-[200px] space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex justify-between items-center p-3 bg-slate-50 rounded-xl group hover:bg-slate-100 transition-colors">
            <span className="text-sm font-medium text-slate-700">{typeof item === 'string' ? item : item.label}</span>
            <button
              onClick={() => handleDelete(idx)}
              className="text-slate-400 hover:text-rose-500 transition-colors p-1"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        {items.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-4">ไม่มีรายการ</p>
        )}
      </div>
    </div>
  );
};

const SortableListManager = ({ 
  title, 
  items = [], 
  onUpdate, 
  placeholder, 
  icon: Icon, 
  onSave,
  type = 'status'
}) => {
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemType, setNewItemType] = useState('active');
  const [selectedColor, setSelectedColor] = useState(colorPresets[0].value);
  const [editingIndex, setEditingIndex] = useState(-1);
  const [draggedItemIndex, setDraggedItemIndex] = useState(null);

  const handleAddOrUpdate = () => {
    if (!newItemLabel.trim()) return;

    if (editingIndex >= 0) {
      const updated = [...items];
      updated[editingIndex] = {
        ...updated[editingIndex],
        label: newItemLabel.trim(),
        type: type === 'transport' ? newItemType : undefined,
        color: selectedColor
      };
      onUpdate(updated);
      onSave(updated);
      setEditingIndex(-1);
    } else {
      const newItem = {
        value: `custom_${Date.now()}`,
        label: newItemLabel.trim(),
        type: type === 'transport' ? newItemType : undefined,
        color: selectedColor
      };
      const updated = [...items, newItem];
      onUpdate(updated);
      onSave(updated);
    }

    setNewItemLabel('');
    setSelectedColor(colorPresets[0].value);
    setNewItemType('active');
  };

  const handleEdit = (index) => {
    const item = items[index];
    setEditingIndex(index);
    setNewItemLabel(item.label || '');
    setSelectedColor(item.color || colorPresets[0].value);
    if (item.type) setNewItemType(item.type);
  };

  const handleCancelEdit = () => {
    setEditingIndex(-1);
    setNewItemLabel('');
    setSelectedColor(colorPresets[0].value);
    setNewItemType('active');
  };

  const handleDelete = (index) => {
    const updatedItems = items.filter((_, i) => i !== index);
    onUpdate(updatedItems);
    onSave(updatedItems);
    if (editingIndex === index) handleCancelEdit();
  };

  const onDragStart = (e, index) => {
    setDraggedItemIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e, index) => {
    e.preventDefault();
    if (draggedItemIndex === null || draggedItemIndex === index) return;
    const newItems = [...items];
    const draggedItem = newItems[draggedItemIndex];
    newItems.splice(draggedItemIndex, 1);
    newItems.splice(index, 0, draggedItem);
    setDraggedItemIndex(index);
    onUpdate(newItems);
  };

  const onDragEnd = () => {
    setDraggedItemIndex(null);
    onSave(items);
  };

  const isEditing = editingIndex >= 0;

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col h-full">
      <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-slate-800 font-bold">
          <div className="p-2 bg-violet-50 text-violet-600 rounded-lg">
            <Icon className="w-5 h-5" />
          </div>
          {title}
        </div>
        {isEditing && (
          <span className="text-xs font-bold text-amber-500 bg-amber-50 px-2 py-1 rounded-lg animate-pulse">
            กำลังแก้ไข
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 mb-6 p-4 bg-slate-50/80 rounded-2xl border border-slate-100">
        <input
          type="text"
          value={newItemLabel}
          onChange={(e) => setNewItemLabel(e.target.value)}
          placeholder={placeholder}
          className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400 transition-all font-medium"
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAddOrUpdate();
          }}
        />
        
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 min-w-[140px]">
            <StatusDropdown
              value={selectedColor}
              onChange={setSelectedColor}
              options={colorPresets.map(p => ({ value: p.value, label: p.name, color: p.value, dotColor: p.dot }))}
              showDot={true}
              size="sm"
              ariaLabel="เลือกชุดสี"
            />
          </div>

          <div className="flex gap-2">
            {isEditing ? (
              <>
                <button
                  onClick={handleAddOrUpdate}
                  className="flex-1 sm:flex-none px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition flex items-center justify-center font-bold text-xs cursor-pointer active:scale-95 shadow-sm"
                  title="บันทึก"
                >
                  <Check className="w-4 h-4 mr-1" /> บันทึก
                </button>
                <button
                  onClick={handleCancelEdit}
                  className="p-2 bg-slate-200 text-slate-600 rounded-xl hover:bg-slate-300 transition flex items-center justify-center cursor-pointer active:scale-95"
                  title="ยกเลิก"
                >
                  <X className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                onClick={handleAddOrUpdate}
                className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-xl transition flex items-center justify-center font-bold text-xs shadow-md shadow-violet-200/50 cursor-pointer active:scale-95"
                title="เพิ่ม"
              >
                <Plus className="w-4 h-4 mr-1" /> เพิ่ม
              </button>
            )}
          </div>
        </div>

        {/* Color preview row */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-xs text-slate-500 font-bold tracking-normal mr-1">สีพรีเซ็ต:</span>
          {colorPresets.map(preset => (
            <button
              key={preset.name}
              type="button"
              onClick={() => setSelectedColor(preset.value)}
              className={`w-5 h-5 rounded-full ${preset.dot} transition-transform flex items-center justify-center cursor-pointer ${
                selectedColor === preset.value ? 'scale-125 ring-2 ring-violet-500 ring-offset-1' : 'hover:scale-110 opacity-70 hover:opacity-100'
              }`}
              title={preset.name}
            >
              {selectedColor === preset.value && <Check className="w-3 h-3 text-white stroke-[3]" />}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar max-h-[300px] space-y-2 pr-1">
        {items.map((item, idx) => (
          <div 
            key={item.value || idx} 
            draggable
            onDragStart={(e) => onDragStart(e, idx)}
            onDragOver={(e) => onDragOver(e, idx)}
            onDragEnd={onDragEnd}
            className={`flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-white hover:border-slate-300 transition-all cursor-move select-none shadow-sm ${
              draggedItemIndex === idx ? 'opacity-40 border-dashed border-violet-400' : ''
            } ${editingIndex === idx ? 'ring-2 ring-amber-400 bg-amber-50/20' : ''}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
              <span className={`text-xs px-2.5 py-1 rounded-lg border font-bold truncate ${item.color || 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                {item.label}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-2">
              <button
                onClick={() => handleEdit(idx)}
                className="p-1 text-slate-400 hover:text-violet-600 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                title="แก้ไข"
              >
                <Edit className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDelete(idx)}
                className="p-1 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                title="ลบ"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

function Settings({
  isSyncingSettings,
  isUploadingProfile,
  handleProfileImageUpload,
  userProfile,
  requestDeleteProfile,
  driveFolderId,
  setDriveFolderId,
  driveFolders = [],
  setDriveFolders,
  saveSystemSettings,
  assetsDriveFolderId,
  setAssetsDriveFolderId,
  deployUrl,
  setDeployUrl,
  webAppUrl,
  setWebAppUrl,
  studio3dAppUrl = '/studio-3d-app/',
  setStudio3dAppUrl,
  studio3dMediaScriptUrl = '',
  setStudio3dMediaScriptUrl,
  shopInfo = {},
  setShopInfo,
  isUploadingLogo,
  handleLogoUpload,
  requestDeleteLogo,
  isSaving,
  themeColors = defaultThemeColors,
  projectCategories = [],
  setProjectCategories,
  expenseCategories = [],
  setExpenseCategories,
  dealStatuses = [],
  setDealStatuses,
  transportStatuses = [],
  setTransportStatuses,
  paymentStatuses = [],
  setPaymentStatuses,
  handleLogout,
  processImageUrl = (url) => url,
  defaultCategory = 'permissions',
  onUpdateUserProfile = null,
  rolePermissions = {},
  staffList = [],
  lineBotQrFolderId = '',
  driveUploadUrl = ''
}) {
  const [activeCategory, setActiveCategory] = useState(defaultCategory || 'permissions');
  const displayedDriveFolders = driveFolders.some(f => f.type === 'inventory') ? driveFolders : [...driveFolders, {id: 'f_inventory', name: 'รูปสินค้าในคลัง', type: 'inventory', folderId: ''}];
  const isAdminUser = Boolean(rolePermissions?.isAdmin || String(userProfile?.role || '').toLowerCase() === 'admin');
  const resolvedLineBotQrFolderId =
    lineBotQrFolderId ||
    (displayedDriveFolders || []).find((f) => f?.type === 'line_bot_qr' && f?.folderId)?.folderId ||
    '';
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
  const [isSavingStudio3D, setIsSavingStudio3D] = useState(false);

  // Theme Sync & Lag-free Debounced Save
  const saveThemeTimeoutRef = useRef(null);
  const rafThemeIdRef = useRef(null);
  const customColorInputRef = useRef(null);
  const customSwatchRef = useRef(null);
  const shopInfoRef = useRef(shopInfo);
  shopInfoRef.current = shopInfo;

  // GPS Location Locator State & Handler
  const [isLocatingGps, setIsLocatingGps] = useState(false);

  const handleGetShopCurrentGps = () => {
    if (!navigator.geolocation) {
      showToast('เบราว์เซอร์ไม่รองรับ Geolocation', 'error');
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        const coordsStr = `${lat}, ${lng}`;
        const mapUrl = `https://maps.google.com/?q=${lat},${lng}`;
        const updatedShop = {
          ...shopInfo,
          gpsLocation: coordsStr,
          mapLink: shopInfo.mapLink || mapUrl
        };
        setShopInfo(updatedShop);
        setIsLocatingGps(false);
        showToast(`ดึงพิกัดร้านจาก GPS สำเร็จ: ${coordsStr}`, 'success');
      },
      (err) => {
        setIsLocatingGps(false);
        showToast(`ไม่สามารถดึงพิกัดได้: ${err.message}`, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Sync native input value when shopInfo.customColorValue updates externally
  useEffect(() => {
    if (customColorInputRef.current && shopInfo.customColorValue) {
      customColorInputRef.current.value = shopInfo.customColorValue;
    }
    if (customSwatchRef.current && shopInfo.themeColor === 'custom' && shopInfo.customColorValue) {
      customSwatchRef.current.style.background = shopInfo.customColorValue;
    }
  }, [shopInfo.customColorValue, shopInfo.themeColor]);

  const applyThemeUpdate = (updatedShopInfo) => {
    setShopInfo(updatedShopInfo);
    applyThemeVariables(updatedShopInfo.themeColor, updatedShopInfo.themeMode, updatedShopInfo.customColorValue);
    try {
      localStorage.setItem('nexus_shop_info', JSON.stringify(updatedShopInfo));
      broadcastShopInfoSync(updatedShopInfo);
    } catch (e) {}

    // 350ms Debounce for backend/network write to ensure silky-smooth 60fps color selection
    if (saveThemeTimeoutRef.current) clearTimeout(saveThemeTimeoutRef.current);
    saveThemeTimeoutRef.current = setTimeout(() => {
      if (saveSystemSettings) {
        saveSystemSettings('shop_info', updatedShopInfo, { silent: true });
      }
    }, 350);
  };

  const handleColorDrag = (val) => {
    if (!val) return;
    // 1. Instantly update custom swatch DOM directly (0ms, no React render)
    if (customSwatchRef.current) {
      customSwatchRef.current.style.background = val;
    }
    // 2. 60-120fps CSS variable update on :root (0.02ms)
    if (rafThemeIdRef.current) cancelAnimationFrame(rafThemeIdRef.current);
    rafThemeIdRef.current = requestAnimationFrame(() => {
      applyThemeVariables('custom', shopInfoRef.current?.themeMode, val);
    });
    // 3. Debounce React state & storage sync to avoid re-rendering App.jsx during active drag
    if (saveThemeTimeoutRef.current) clearTimeout(saveThemeTimeoutRef.current);
    saveThemeTimeoutRef.current = setTimeout(() => {
      applyThemeUpdate({
        ...shopInfoRef.current,
        themeColor: 'custom',
        customColorValue: val
      });
    }, 180);
  };

  const handleColorCommit = (val) => {
    if (!val) return;
    if (rafThemeIdRef.current) cancelAnimationFrame(rafThemeIdRef.current);
    if (saveThemeTimeoutRef.current) clearTimeout(saveThemeTimeoutRef.current);
    if (customSwatchRef.current) {
      customSwatchRef.current.style.background = val;
    }
    applyThemeVariables('custom', shopInfoRef.current?.themeMode, val);
    applyThemeUpdate({
      ...shopInfoRef.current,
      themeColor: 'custom',
      customColorValue: val
    });
  };

  // Permissions Matrix State (matching Screenshot 2)
  const [permissionMatrix, setPermissionMatrix] = useState(() => {
    try {
      const saved = localStorage.getItem('f2u_role_permissions');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEFAULT_PERMISSION_MATRIX;
  });
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);

  // Custom Role Modal & Delete State
  const [isAddRoleModalOpen, setIsAddRoleModalOpen] = useState(false);
  const {
    register: registerRole,
    handleSubmit: handleSubmitRole,
    watch: watchRole,
    reset: resetRoleForm,
    setValue: setRoleValue,
    getValues: getRoleValues,
    setError: setRoleError,
    formState: { errors: roleErrors }
  } = useForm({
    resolver: zodResolver(customRoleFormSchema),
    defaultValues: {
      label: '',
      name: '',
      code: '',
      description: '',
      allowed_pages: ['Home', 'Calendar', 'Plans'],
      can_edit_pricing: false,
      can_delete_project: false,
      can_borrow_tools: true,
      can_manage_users: false,
      can_manage_tasks: false,
      can_manage_tutorials: false
    }
  });
  const watchedNewRole = watchRole();
  const {
    requestClose: requestCloseAddRoleModal,
    closeConfirmDialog: addRoleCloseConfirmDialog,
  } = useModalCloseGuard({
    isOpen: isAddRoleModalOpen,
    onClose: () => setIsAddRoleModalOpen(false),
    shouldConfirm: true,
    watch: isAddRoleModalOpen ? watchedNewRole : null,
    listenEscape: true,
  });
  const [deleteRoleConfirm, setDeleteRoleConfirm] = useState({ isOpen: false, roleKey: null, roleLabel: '' });

  // Load Cloud Roles from Supabase on mount
  useEffect(() => {
    const fetchCloudRoles = async () => {
      try {
        const client = getActiveClient();
        if (!client) return;
        let { data, error } = await client
          .from('roles')
          .select('id,name,label,code,allowed_pages,can_edit_pricing,can_delete_project,can_borrow_tools,can_manage_users,can_manage_tasks,can_manage_tutorials,is_system_role');
        if (error && (error.code === '42703' || error.code === 'PGRST204')) {
          ({ data, error } = await client
            .from('roles')
            .select('id,name,label,code,allowed_pages,can_edit_pricing,can_delete_project,can_borrow_tools,can_manage_users,is_system_role'));
        }
        if (!error && Array.isArray(data) && data.length > 0) {
          setPermissionMatrix(prev => {
            const cloudMatrix = {};
            data.forEach(r => {
              const def = DEFAULT_PERMISSION_MATRIX[r.name] || {};
              cloudMatrix[r.name] = {
                label: r.label || def.label || r.name,
                code: r.code || def.code || '99',
                description: r.description || prev?.[r.name]?.description || def.description || '',
                allowed_pages: Array.isArray(r.allowed_pages)
                  ? r.allowed_pages.map(p => (p === 'Venues' ? 'Locations' : p))
                  : (def.allowed_pages || []),
                can_edit_pricing: r.can_edit_pricing !== undefined ? !!r.can_edit_pricing : !!def.can_edit_pricing,
                can_delete_project: r.can_delete_project !== undefined ? !!r.can_delete_project : !!def.can_delete_project,
                can_borrow_tools: r.can_borrow_tools !== undefined ? !!r.can_borrow_tools : (def.can_borrow_tools !== undefined ? def.can_borrow_tools : true),
                can_manage_users: r.can_manage_users !== undefined ? !!r.can_manage_users : !!def.can_manage_users,
                can_manage_tasks: r.can_manage_tasks !== undefined ? !!r.can_manage_tasks : !!def.can_manage_tasks,
                can_manage_tutorials: r.can_manage_tutorials !== undefined ? !!r.can_manage_tutorials : !!def.can_manage_tutorials,
                is_system_role: ['admin', 'technician', 'driver', 'accountant'].includes(r.name) || !!r.is_system_role
              };
            });
            const merged = { ...DEFAULT_PERMISSION_MATRIX, ...cloudMatrix };
            localStorage.setItem('f2u_role_permissions', JSON.stringify(merged));
            return merged;
          });
        }
      } catch (err) {
        console.warn('Could not load roles from Supabase:', err);
      }
    };
    fetchCloudRoles();
  }, []);

  // Update defaultCategory when passed from parent
  useEffect(() => {
    if (defaultCategory) setActiveCategory(defaultCategory);
  }, [defaultCategory]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ show: true, message, type });
  }, []);

  const handleCloseToast = useCallback(() => {
    setToast((prev) => ({ ...prev, show: false }));
  }, []);

  // Toggle Page in Permission Matrix
  const handleTogglePage = (roleKey, pageId) => {
    setPermissionMatrix(prev => {
      const currentRole = prev[roleKey] || { allowed_pages: [] };
      const pages = currentRole.allowed_pages || [];
      const hasPage = pages.includes(pageId) || (pageId === 'Locations' && pages.includes('Venues'));
      let updatedPages;
      if (hasPage) {
        updatedPages = pages.filter(p => p !== pageId && (pageId !== 'Locations' || p !== 'Venues'));
      } else {
        updatedPages = [...pages.filter(p => pageId !== 'Locations' || p !== 'Venues'), pageId];
      }
      return {
        ...prev,
        [roleKey]: {
          ...currentRole,
          allowed_pages: updatedPages
        }
      };
    });
  };

  // Toggle Action Permission in Permission Matrix
  const handleToggleAction = (roleKey, actionKey) => {
    setPermissionMatrix(prev => {
      const currentRole = prev[roleKey] || {};
      return {
        ...prev,
        [roleKey]: {
          ...currentRole,
          [actionKey]: !currentRole[actionKey]
        }
      };
    });
  };

  // Save Permission Matrix to LocalStorage & Supabase
  const handleSavePermissionMatrix = async () => {
    setIsSavingPermissions(true);
    try {
      // Batch upsert all roles to Supabase roles table in a single HTTP request
      const normalizedMatrix = {};
      Object.entries(permissionMatrix).forEach(([roleName, p]) => {
        normalizedMatrix[roleName] = {
          ...p,
          allowed_pages: Array.from(new Set((p.allowed_pages || []).map(pg => (pg === 'Venues' ? 'Locations' : pg))))
        };
      });

      const client = getActiveClient();
      if (client) {
        const rolePayloads = Object.entries(normalizedMatrix).map(([roleName, p]) => ({
          name: roleName,
          label: p.label || roleName,
          code: p.code || '99',
          description: p.description || '',
          allowed_pages: p.allowed_pages || [],
          can_edit_pricing: !!p.can_edit_pricing,
          can_delete_project: !!p.can_delete_project,
          can_borrow_tools: !!p.can_borrow_tools,
          can_manage_users: !!p.can_manage_users,
          can_manage_tasks: !!p.can_manage_tasks,
          can_manage_tutorials: !!p.can_manage_tutorials,
          is_system_role: p.is_system_role !== undefined ? p.is_system_role : ['admin', 'technician', 'driver', 'accountant'].includes(roleName)
        }));
        if (rolePayloads.length > 0) {
          let { error: upsertError } = await client.from('roles').upsert(rolePayloads, { onConflict: 'name' });
          if (upsertError && (upsertError.code === '42703' || upsertError.code === 'PGRST204')) {
            const legacyPayloads = rolePayloads.map((item) => {
              const copy = { ...item };
              delete copy.can_manage_tasks;
              delete copy.can_manage_tutorials;
              return copy;
            });
            ({ error: upsertError } = await client.from('roles').upsert(legacyPayloads, { onConflict: 'name' }));
          }
          if (upsertError) {
            throw new Error(upsertError.message || 'ไม่สามารถบันทึกสิทธิ์ลงระบบได้');
          }
        }
      }

      setPermissionMatrix(normalizedMatrix);
      localStorage.setItem('f2u_role_permissions', JSON.stringify(normalizedMatrix));
      broadcastPermissionsUpdated(normalizedMatrix);

      showToast('บันทึกการตั้งค่าสิทธิ์และบทบาทเรียบร้อยแล้ว', 'success');
    } catch (err) {
      console.error('Error saving role permissions:', err);
      showToast('เกิดข้อผิดพลาดในการบันทึกสิทธิ์: ' + (err?.message || 'กรุณาลองใหม่'), 'error');
    } finally {
      setIsSavingPermissions(false);
    }
  };

  // Reset Permission Matrix to Defaults
  const handleResetPermissions = () => {
    setPermissionMatrix(DEFAULT_PERMISSION_MATRIX);
    showToast('รีเซ็ตสิทธิ์เป็นค่าเริ่มต้นแล้ว (กรุณากดบันทึก)', 'info');
  };

  // Helper to open Add Role modal with auto-suggested 2-digit code
  const handleOpenAddRole = () => {
    const existingCodes = Object.values(permissionMatrix)
      .map(r => parseInt(r.code, 10))
      .filter(n => !isNaN(n) && n >= 10 && n < 90);
    const maxCode = existingCodes.length > 0 ? Math.max(...existingCodes) : 41;
    const nextCode = String(maxCode >= 41 ? maxCode + 10 : 51);

    resetRoleForm({
      label: '',
      name: '',
      code: nextCode,
      description: '',
      allowed_pages: ['Home', 'Calendar', 'Plans'],
      can_edit_pricing: false,
      can_delete_project: false,
      can_borrow_tools: true,
      can_manage_users: false,
      can_manage_tasks: false,
      can_manage_tutorials: false
    });
    setIsAddRoleModalOpen(true);
  };

  // Create new Custom Role
  const handleCreateRole = async (data) => {
    const roleKey = data.name.trim().toLowerCase();

    if (permissionMatrix[roleKey]) {
      const dupMsg = `รหัสบทบาท "${roleKey}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น`;
      setRoleError('name', { type: 'manual', message: dupMsg });
      showToast(dupMsg, 'error');
      return;
    }

    const allRoleValues = getRoleValues();
    const newRole = {
      label: data.label.trim(),
      code: (data.code || '').trim() || '51',
      description: (data.description || '').trim(),
      allowed_pages: allRoleValues.allowed_pages || ['Home', 'Calendar', 'Plans'],
      can_edit_pricing: !!allRoleValues.can_edit_pricing,
      can_delete_project: !!allRoleValues.can_delete_project,
      can_borrow_tools: !!allRoleValues.can_borrow_tools,
      can_manage_users: !!allRoleValues.can_manage_users,
      can_manage_tasks: !!allRoleValues.can_manage_tasks,
      can_manage_tutorials: !!allRoleValues.can_manage_tutorials,
      is_system_role: false
    };

    const updated = {
      ...permissionMatrix,
      [roleKey]: newRole
    };

    setPermissionMatrix(updated);
    localStorage.setItem('f2u_role_permissions', JSON.stringify(updated));
    broadcastPermissionsUpdated(updated);

    // Persist to Supabase if connected
    try {
      const client = getActiveClient();
      if (client) {
        const rolePayload = {
          name: roleKey,
          label: newRole.label,
          code: newRole.code,
          description: newRole.description,
          allowed_pages: newRole.allowed_pages,
          can_edit_pricing: newRole.can_edit_pricing,
          can_delete_project: newRole.can_delete_project,
          can_borrow_tools: newRole.can_borrow_tools,
          can_manage_users: newRole.can_manage_users,
          can_manage_tasks: newRole.can_manage_tasks,
          can_manage_tutorials: newRole.can_manage_tutorials,
          is_system_role: false
        };
        const { error: createErr } = await client.from('roles').upsert(rolePayload, { onConflict: 'name' });
        if (createErr && (createErr.code === '42703' || createErr.code === 'PGRST204')) {
          const legacyRolePayload = { ...rolePayload };
          delete legacyRolePayload.can_manage_tasks;
          delete legacyRolePayload.can_manage_tutorials;
          await client.from('roles').upsert(legacyRolePayload, { onConflict: 'name' });
        }
      }
    } catch (err) {
      console.warn('Could not save new role to Supabase:', err);
    }

    setIsAddRoleModalOpen(false);
    showToast(`เพิ่มบทบาท "${newRole.label}" เรียบร้อยแล้ว`, 'success');
  };

  // Delete Custom Role Confirmation
  const handleConfirmDeleteRole = async () => {
    if (!deleteRoleConfirm.roleKey) return;
    const roleKey = deleteRoleConfirm.roleKey;

    const copy = { ...permissionMatrix };
    delete copy[roleKey];

    setPermissionMatrix(copy);
    localStorage.setItem('f2u_role_permissions', JSON.stringify(copy));
    broadcastPermissionsUpdated(copy);

    try {
      const client = getActiveClient();
      if (client) {
        await client.from('roles').delete().eq('name', roleKey);
      }
    } catch (err) {
      console.warn('Could not delete role from Supabase:', err);
    }

    setDeleteRoleConfirm({ isOpen: false, roleKey: null, roleLabel: '' });
    showToast('ลบบทบาทเรียบร้อยแล้ว', 'success');
  };

  return (
    <div className="w-full flex-1 px-4 sm:px-8 lg:px-10 pt-4 pb-24 md:pb-12 min-h-full space-y-6">
      
      {/* Settings Top Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 font-medium">
          <span className="text-slate-400">ระบบ Flower2U</span>
          <span className="text-slate-300">/</span>
          <span className="text-violet-700 font-bold bg-violet-50 px-2.5 py-1 rounded-xl border border-violet-100/80 flex items-center gap-1.5">
            {(() => {
              const currentCat = SETTINGS_CATEGORIES.find(c => c.id === activeCategory);
              if (!currentCat) return <span>ตั้งค่าระบบ</span>;
              const IconComp = currentCat.icon;
              return (
                <>
                  <IconComp className="w-3.5 h-3.5 text-violet-600" />
                  <span>{currentCat.label}</span>
                </>
              );
            })()}
          </span>
          <span className="hidden md:inline text-slate-400 text-xs">
            — {SETTINGS_CATEGORIES.find(c => c.id === activeCategory)?.desc}
          </span>
        </div>

        {isSyncingSettings && (
          <span className="flex items-center gap-1.5 text-xs font-bold bg-violet-50 text-violet-700 px-3 py-1 rounded-full animate-pulse border border-violet-100 shadow-sm">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            กำลังซิงค์การตั้งค่า...
          </span>
        )}
      </div>

      {/* Main 2-Column Responsive Layout */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        
        {/* Left Column: Categorized Navigation (Sticky on Desktop) */}
        <aside className="w-full lg:w-64 xl:w-72 shrink-0 lg:sticky lg:top-4 self-start space-y-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-2 sm:p-3 overflow-hidden">
            <div className="text-xs font-extrabold text-slate-500 tracking-normal px-3 py-2 hidden lg:block">
              หมวดหมู่การตั้งค่า
            </div>
            
            {/* Nav list / horizontal scroll on mobile */}
            <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible custom-scrollbar pb-1 lg:pb-0">
              {SETTINGS_CATEGORIES.map(cat => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all text-left shrink-0 lg:shrink cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-violet-200/60'
                        : 'text-slate-600 hover:bg-violet-50/50 hover:text-slate-900'
                    }`}
                  >
                    <div className={`p-1.5 rounded-lg shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{cat.label}</div>
                      <div className={`text-xs font-normal truncate hidden lg:block ${isActive ? 'text-violet-100' : 'text-slate-400'}`}>
                        {cat.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Column: Active Category Content */}
        <section aria-label="รายละเอียดการตั้งค่า" className="flex-1 w-full min-w-0 space-y-6">

          {/* ============================================================ */}
          {/* TAB: ROLES & PERMISSIONS MATRIX */}
          {/* ============================================================ */}
          {activeCategory === 'permissions' && (
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden p-5 sm:p-7 space-y-6">
              
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-violet-50 text-violet-600 rounded-2xl shrink-0 mt-0.5 border border-violet-100/80">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                      ตารางสิทธิ์การใช้งานของแต่ละตำแหน่ง (Roles &amp; Permissions Matrix)
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                      กำหนดการเข้าถึงหน้าจอและฟังก์ชันพิเศษของแต่ละตำแหน่งในร้านค้า เพิ่มบทบาทใหม่ หรือปรับแต่งสิทธิ์
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 self-start xl:self-center">
                  <button
                    type="button"
                    onClick={handleOpenAddRole}
                    className="px-3.5 py-2 bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-bold rounded-xl border border-violet-200/80 transition flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-sm"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>+ เพิ่มบทบาทใหม่</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetPermissions}
                    className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                    title="รีเซ็ตเป็นค่าเริ่มต้น"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>ค่าเริ่มต้น</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePermissionMatrix}
                    disabled={isSavingPermissions}
                    className="px-4 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white text-xs font-bold rounded-xl shadow-md shadow-violet-200/50 transition flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {isSavingPermissions ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>บันทึกสิทธิ์</span>
                  </button>
                </div>
              </div>

              {/* Matrix Table with Sticky Row Label Column & Centered Toggle Cells */}
              <div className="overflow-x-auto border border-slate-200/80 rounded-2xl shadow-sm">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-700">
                      <th className="py-3.5 px-5 font-extrabold min-w-[240px] sm:min-w-[280px] sticky left-0 z-20 bg-slate-50 border-r border-slate-200/80 shadow-[2px_0_5px_rgba(0,0,0,0.02)]">
                        <span className="text-xs font-bold text-slate-600 tracking-normal">ส่วนของระบบ / ฟังก์ชันการใช้งาน</span>
                      </th>
                      {Object.keys(permissionMatrix).map(roleKey => {
                        const r = permissionMatrix[roleKey] || DEFAULT_PERMISSION_MATRIX[roleKey] || {};
                        const isProtected = roleKey === 'admin' || r.is_system_role;
                        return (
                          <th key={roleKey} className="py-3.5 px-4 font-bold text-center min-w-[140px] sm:min-w-[160px] border-r border-slate-100 last:border-r-0 relative group">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <div className="flex items-center gap-1.5 justify-center">
                                <span className="text-slate-900 font-black text-xs sm:text-sm text-center line-clamp-1">{r.label}</span>
                                {!isProtected && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteRoleConfirm({ isOpen: true, roleKey, roleLabel: r.label })}
                                    className="opacity-40 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                    title={`ลบบทบาท ${r.label}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <span className="font-mono text-xs font-bold text-violet-700 bg-violet-100/70 px-2 py-0.5 rounded-full border border-violet-200/60 shadow-xs">
                                รหัส {r.code || '99'}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {/* Section 1: Modules / Pages */}
                    <tr className="bg-slate-100/70 border-y border-slate-200/80">
                      <td colSpan={Object.keys(permissionMatrix).length + 1} className="py-2.5 px-5 text-xs font-bold text-slate-600 tracking-normal">
                        <div className="flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 text-violet-600" />
                          <span>การเข้าถึงหน้าจอและเมนูนำทาง (Navigation Access)</span>
                        </div>
                      </td>
                    </tr>

                    {SYSTEM_MODULES.map((mod) => (
                      <tr key={mod.id} className="hover:bg-violet-50/20 transition-colors group">
                        <td className="py-3 px-5 font-medium sticky left-0 z-10 bg-white group-hover:bg-violet-50/20 border-r border-slate-200/80 shadow-[2px_0_5px_rgba(0,0,0,0.02)] transition-colors">
                          <div className="text-slate-800 font-bold text-xs sm:text-sm">{mod.label}</div>
                          <div className="text-xs text-slate-500 font-medium mt-0.5 leading-snug">{mod.desc}</div>
                        </td>

                        {Object.keys(permissionMatrix).map(roleKey => {
                          const isAllowed = permissionMatrix[roleKey]?.allowed_pages?.includes(mod.id) || (mod.id === 'Locations' && permissionMatrix[roleKey]?.allowed_pages?.includes('Venues'));
                          return (
                            <td 
                              key={roleKey} 
                              onClick={() => handleTogglePage(roleKey, mod.id)}
                              className="py-3 px-4 text-center cursor-pointer border-r border-slate-100 last:border-r-0 hover:bg-violet-50/40 transition-colors select-none"
                            >
                              <div className="flex items-center justify-center">
                                <div className={`w-5 h-5 rounded-lg flex items-center justify-center transition-all ${
                                  isAllowed 
                                    ? 'bg-violet-600 text-white shadow-xs shadow-violet-300' 
                                    : 'border-2 border-slate-200 hover:border-slate-300 bg-white'
                                }`}>
                                  {isAllowed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                </div>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    {/* Section 2: Special Actions */}
                    <tr className="bg-slate-100/70 border-y border-slate-200/80">
                      <td colSpan={Object.keys(permissionMatrix).length + 1} className="py-2.5 px-5 text-xs font-bold text-slate-600 tracking-normal">
                        <div className="flex items-center gap-2">
                          <Lock className="w-3.5 h-3.5 text-violet-600" />
                          <span>สิทธิ์การทำรายการพิเศษ (Action Permissions)</span>
                        </div>
                      </td>
                    </tr>

                    {ACTION_PERMISSIONS.map((action) => (
                      <tr key={action.key} className="hover:bg-violet-50/20 transition-colors group">
                        <td className="py-3 px-5 font-medium sticky left-0 z-10 bg-white group-hover:bg-violet-50/20 border-r border-slate-200/80 shadow-[2px_0_5px_rgba(0,0,0,0.02)] transition-colors">
                          <div className="text-slate-800 font-bold text-xs sm:text-sm">{action.label}</div>
                          <div className="text-xs text-slate-500 font-medium mt-0.5 leading-snug">{action.desc}</div>
                        </td>

                        {Object.keys(permissionMatrix).map(roleKey => {
                          const isGranted = permissionMatrix[roleKey]?.[action.key];
                          return (
                            <td 
                              key={roleKey} 
                              onClick={() => handleToggleAction(roleKey, action.key)}
                              className="py-3 px-4 text-center cursor-pointer border-r border-slate-100 last:border-r-0 hover:bg-violet-50/40 transition-colors select-none"
                            >
                              <div className="flex items-center justify-center">
                                <div className={`w-5 h-5 rounded-lg flex items-center justify-center transition-all ${
                                  isGranted 
                                    ? 'bg-violet-600 text-white shadow-xs shadow-violet-300' 
                                    : 'border-2 border-slate-200 hover:border-slate-300 bg-white'
                                }`}>
                                  {isGranted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                </div>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Bottom Notice */}
              <div className="p-4 bg-violet-50/70 rounded-2xl border border-violet-100/90 flex items-start gap-3 text-xs text-violet-950">
                <CheckCircle2 className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <span className="font-bold">การมีผลบังคับใช้:</span> เมื่อบันทึกสิทธิ์ พนักงานในระบบจะเห็นเฉพาะเมนูที่ตำแหน่งตนเองได้รับอนุญาตทันที สำหรับผู้ดูแลระบบ (Admin) จะมีสิทธิ์เข้าถึงทุกหน้าโดยสมบูรณ์
                </div>
              </div>

              {/* Modal: Add New Role */}
              {addRoleCloseConfirmDialog}
              {isAddRoleModalOpen && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
                  <div
                    className="fixed inset-0 bg-slate-900/60 backdrop-blur-md backdrop-animate-in"
                  />
                  <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90dvh] relative z-10 modal-animate-in">
                    <div className="px-5 py-4 border-b border-slate-100 bg-white sticky top-0 z-20 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-violet-50 text-violet-600 rounded-xl">
                          <UserPlus className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-black text-slate-900">เพิ่มบทบาท / ตำแหน่งใหม่</h3>
                          <p className="text-xs text-slate-500">สร้างตำแหน่งใหม่และกำหนดสิทธิ์เข้าถึงหน้าจอ</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={requestCloseAddRoleModal}
                        aria-label="ปิดหน้าต่าง"
                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <form onSubmit={handleSubmitRole(handleCreateRole)} noValidate className="flex flex-col flex-1 min-h-0 overflow-hidden">
                      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              ชื่อตำแหน่ง (ภาษาไทย) *
                            </label>
                            <input
                              type="text"
                              {...registerRole('label')}
                              placeholder="เช่น ผู้จัดการสาขา, ช่างภาพ"
                              className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs sm:text-sm font-bold focus:bg-white focus:outline-none focus:ring-2 ${
                                roleErrors.label
                                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                                  : 'border-slate-200 focus:ring-violet-500/20 focus:border-violet-500'
                              }`}
                            />
                            {roleErrors.label && (
                              <p className="text-rose-500 text-xs font-bold mt-1 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                {roleErrors.label.message}
                              </p>
                            )}
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              รหัส 2 หลัก
                            </label>
                            <input
                              type="text"
                              maxLength={4}
                              {...registerRole('code')}
                              placeholder="เช่น 51"
                              className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs sm:text-sm font-mono font-bold text-center focus:bg-white focus:outline-none focus:ring-2 ${
                                roleErrors.code
                                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                                  : 'border-slate-200 focus:ring-violet-500/20 focus:border-violet-500'
                              }`}
                            />
                            {roleErrors.code && (
                              <p className="text-rose-500 text-xs font-bold mt-1 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                {roleErrors.code.message}
                              </p>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                            <span>Key ระบบ (ภาษาอังกฤษพิมพ์เล็ก) *</span>
                            <span className="text-xs text-slate-400">a-z, 0-9, -, _</span>
                          </label>
                          <input
                            type="text"
                            {...registerRole('name')}
                            placeholder="เช่น branch_manager, photographer"
                            className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs sm:text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 ${
                              roleErrors.name
                                ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                                : 'border-slate-200 focus:ring-violet-500/20 focus:border-violet-500'
                            }`}
                          />
                          {roleErrors.name && (
                            <p className="text-rose-500 text-xs font-bold mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              {roleErrors.name.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            คำอธิบายบทบาทและหน้าที่
                          </label>
                          <textarea
                            rows={2}
                            {...registerRole('description')}
                            placeholder="ระบุหน้าที่ความรับผิดชอบของตำแหน่งนี้..."
                            className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 ${
                              roleErrors.description
                                ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                                : 'border-slate-200 focus:ring-violet-500/20 focus:border-violet-500'
                            }`}
                          />
                          {roleErrors.description && (
                            <p className="text-rose-500 text-xs font-bold mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              {roleErrors.description.message}
                            </p>
                          )}
                        </div>

                        {/* Page Permissions Checklist */}
                        <div className="pt-2 border-t border-slate-100">
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-bold text-slate-800">
                              กำหนดหน้าจอที่มองเห็นได้:
                            </label>
                            <div className="flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setRoleValue('allowed_pages', SYSTEM_MODULES.map(m => m.id))}
                                className="text-violet-600 font-bold hover:underline cursor-pointer"
                              >
                                เลือกทั้งหมด
                              </button>
                              <span>|</span>
                              <button
                                type="button"
                                onClick={() => setRoleValue('allowed_pages', [])}
                                className="text-slate-400 font-bold hover:underline cursor-pointer"
                              >
                                ล้าง
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto custom-scrollbar p-2 bg-slate-50 rounded-xl border border-slate-200/60">
                            {SYSTEM_MODULES.map(mod => {
                              const currentPages = watchedNewRole.allowed_pages || [];
                              const checked = currentPages.includes(mod.id) || (mod.id === 'Locations' && currentPages.includes('Venues'));
                              return (
                                <label
                                  key={mod.id}
                                  className={`flex items-center gap-2 p-2 rounded-lg text-xs cursor-pointer transition select-none ${
                                    checked ? 'bg-violet-50/90 text-violet-900 font-bold border border-violet-200/80' : 'text-slate-600 hover:bg-white'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      const cur = getRoleValues('allowed_pages') || [];
                                      const next = checked
                                        ? cur.filter(id => id !== mod.id && (mod.id !== 'Locations' || id !== 'Venues'))
                                        : [...cur.filter(id => mod.id !== 'Locations' || id !== 'Venues'), mod.id];
                                      setRoleValue('allowed_pages', next);
                                    }}
                                    className="rounded border-slate-300 text-violet-600 focus:ring-violet-500 accent-violet-600"
                                  />
                                  <span className="truncate">{mod.label.split('(')[0].trim()}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {/* Action Permissions */}
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <label className="text-xs font-bold text-slate-800 block">
                            สิทธิ์การทำรายการพิเศษ:
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            {ACTION_PERMISSIONS.map(act => (
                              <label
                                key={act.key}
                                className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition select-none border ${
                                  watchedNewRole[act.key]
                                    ? 'bg-violet-50/90 text-violet-900 font-bold border-violet-200/80'
                                    : 'text-slate-600 border-slate-100 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={!!watchedNewRole[act.key]}
                                  onChange={() => setRoleValue(act.key, !getRoleValues(act.key))}
                                  className="rounded border-slate-300 text-violet-600 focus:ring-violet-500 accent-violet-600"
                                />
                                <span className="truncate">{act.label.split('(')[0].trim()}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-t border-slate-100 bg-white flex items-center sm:justify-end gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={requestCloseAddRoleModal}
                          className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="submit"
                          className="flex-1 sm:flex-none h-11 px-4 sm:px-5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white border border-transparent shadow-sm text-sm font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all active:scale-[0.98] cursor-pointer"
                        >
                          สร้างบทบาทใหม่
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Delete Role Confirm Dialog */}
              <ConfirmDialog
                isOpen={deleteRoleConfirm.isOpen}
                title="ยืนยันการลบบทบาท"
                message={`คุณต้องการลบบทบาท "${deleteRoleConfirm.roleLabel}" หรือไม่? หากลบแล้วพนักงานในบทบาทนี้จะถูกนำทางตามค่าเริ่มต้นของระบบ`}
                confirmText="ลบบทบาท"
                cancelText="ยกเลิก"
                type="danger"
                onConfirm={handleConfirmDeleteRole}
                onCancel={() => setDeleteRoleConfirm({ isOpen: false, roleKey: null, roleLabel: '' })}
              />

            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 3: SHOP & BRANDING (ข้อมูลร้าน & แบรนด์) */}
          {/* ============================================================ */}
          {activeCategory === 'shop' && (
            <div className="space-y-6">
              {/* Shop Profile & Logo */}
              <div className="bg-white p-6 sm:p-8 rounded-2xl sm:rounded-[2rem] border border-slate-200/80 shadow-sm space-y-6">
                <h2 className="text-xl font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-4">
                  <StoreIcon className="w-5 h-5 text-violet-600" />
                  <span>ข้อมูลร้านและช่องทางติดต่อ (Shop Branding)</span>
                </h2>

                {/* Logo Uploader */}
                {(() => {
                  const currentLogo = shopInfo.logo || shopInfo.logoUrl || '';
                  return (
                    <div className="flex flex-col sm:flex-row items-center gap-5 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                      <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                        {currentLogo ? (
                          <img src={processImageUrl(currentLogo)} alt="Logo" className="w-full h-full object-contain p-2" />
                        ) : (
                          <ImageIcon className="w-8 h-8 text-slate-300" />
                        )}
                      </div>

                      <div className="space-y-2 text-center sm:text-left flex-1">
                        <h4 className="font-bold text-sm text-slate-800">โลโก้ร้านค้า (Shop Logo)</h4>
                        <p className="text-xs text-slate-500">สำหรับแสดงบนหัวบิล หัวเอกสารเสนอราคา และหัวตาราง</p>
                        <div className="flex items-center justify-center sm:justify-start gap-2 pt-1">
                          <label className="px-3.5 py-1.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-md shadow-violet-200/40">
                            {isUploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                            <span>อัปโหลดโลโก้</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => e.target.files[0] && handleLogoUpload(e.target.files[0])}
                            />
                          </label>
                          {currentLogo && (
                            <button
                              type="button"
                              onClick={requestDeleteLogo}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold border border-rose-100 transition cursor-pointer"
                            >
                              ลบโลโก้
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Shop Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">ชื่อร้าน / แบรนด์</label>
                    <input
                      type="text"
                      value={shopInfo.shopName || ''}
                      onChange={(e) => setShopInfo({ ...shopInfo, shopName: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">เบอร์โทรศัพท์ร้าน</label>
                    <input
                      type="tel"
                      value={shopInfo.phone || ''}
                      onChange={(e) => setShopInfo({ ...shopInfo, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">อีเมลร้าน</label>
                    <input
                      type="email"
                      value={shopInfo.email || ''}
                      onChange={(e) => setShopInfo({ ...shopInfo, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">LINE ID</label>
                    <input
                      type="text"
                      value={shopInfo.line || ''}
                      onChange={(e) => setShopInfo({ ...shopInfo, line: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ที่อยู่หน้าร้าน / สตูดิโอ</label>
                  <textarea
                    rows={2}
                    value={shopInfo.address || ''}
                    onChange={(e) => setShopInfo({ ...shopInfo, address: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                  />
                </div>

                {/* GPS Location & Coordinates for Logistics Map */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-indigo-50/70 via-violet-50/40 to-slate-50 border border-indigo-100 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-slate-900">
                          พิกัด GPS หน้าร้าน / คลังกระจายสินค้า (Logistics Hub)
                        </h4>
                        <p className="text-xs text-slate-500">
                          พิกัดนี้จะใช้เป็นจุดเริ่มต้นคำนวณระยะทางและเส้นทางในหน้า <b>"สถานที่จัดส่ง"</b> โดยอัตโนมัติ
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleGetShopCurrentGps}
                      disabled={isLocatingGps}
                      className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                      title="กดเพื่อดึงพิกัด GPS จากตำแหน่งเครื่องของคุณปัจจุบัน"
                    >
                      <Crosshair className={`w-3.5 h-3.5 ${isLocatingGps ? 'animate-spin text-indigo-600' : 'text-indigo-600'}`} />
                      <span>{isLocatingGps ? 'กำลังระบุพิกัด...' : '📍 ดึงพิกัดจาก GPS ปัจจุบัน'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        พิกัดละติจูด, ลองจิจูด (Latitude, Longitude)
                      </label>
                      <input
                        type="text"
                        placeholder="เช่น 13.736717, 100.523186 หรือวางลิงก์ Google Maps"
                        value={shopInfo.gpsLocation || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setShopInfo(prev => ({ ...prev, gpsLocation: val }));
                        }}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                      />
                      <span className="text-xs text-slate-400 mt-1 block">
                        รองรับทั้งตัวเลขพิกัด หรือวางลิงก์ Google Maps ทุกรูปแบบ
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-700">
                          ลิงก์ Google Maps ของร้าน
                        </label>
                        {shopInfo.mapLink && (
                          <a
                            href={shopInfo.mapLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                          >
                            <span>ทดสอบเปิดแผนที่</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        placeholder="https://maps.google.com/?q=..."
                        value={shopInfo.mapLink || ''}
                        onChange={(e) => setShopInfo(prev => ({ ...prev, mapLink: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                      />
                      <span className="text-xs text-slate-400 mt-1 block">
                        ลิงก์ Google Maps สำหรับให้ทีมงานหรือลูกค้าเปิดดูพิกัดร้าน
                      </span>
                    </div>
                  </div>
                </div>

                {/* Social media inputs */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">ช่องทางโซเชียลมีเดีย</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-violet-500/20 focus-within:border-violet-400">
                      <Facebook className="w-4 h-4 text-blue-600 shrink-0" />
                      <input
                        type="text"
                        placeholder="Facebook Page"
                        value={shopInfo.facebook || ''}
                        onChange={(e) => setShopInfo({ ...shopInfo, facebook: e.target.value })}
                        className="w-full bg-transparent text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40 rounded"
                      />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-violet-500/20 focus-within:border-violet-400">
                      <Instagram className="w-4 h-4 text-pink-600 shrink-0" />
                      <input
                        type="text"
                        placeholder="Instagram Account"
                        value={shopInfo.instagram || ''}
                        onChange={(e) => setShopInfo({ ...shopInfo, instagram: e.target.value })}
                        className="w-full bg-transparent text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40 rounded"
                      />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-violet-500/20 focus-within:border-violet-400">
                      <Music2 className="w-4 h-4 text-slate-900 shrink-0" />
                      <input
                        type="text"
                        placeholder="TikTok"
                        value={shopInfo.tiktok || ''}
                        onChange={(e) => setShopInfo({ ...shopInfo, tiktok: e.target.value })}
                        className="w-full bg-transparent text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40 rounded"
                      />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-violet-500/20 focus-within:border-violet-400">
                      <XIcon className="w-4 h-4 text-slate-800 shrink-0" />
                      <input
                        type="text"
                        placeholder="X / Twitter"
                        value={shopInfo.twitter || ''}
                        onChange={(e) => setShopInfo({ ...shopInfo, twitter: e.target.value })}
                        className="w-full bg-transparent text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40 rounded"
                      />
                    </div>
                  </div>
                </div>

                {/* Theme Selector (ตรงตาม Screenshot 183053: Swatches ทรงกลม + ตัวดูดสี + เลือก Gradient/Solid) */}
                <div className="pt-4 border-t border-slate-100 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Palette className="w-4 h-4 text-violet-600" />
                      <span>ธีมสีหลักของระบบ (Theme Color)</span>
                    </h4>
                    <span className="text-xs text-slate-600 font-medium">
                      เลือกสีสำเร็จรูป หรือคลิกหลอดดูดเพื่อเลือกสีเองแบบ Real-time
                    </span>
                  </div>

                  {/* Circular Color Swatches */}
                  <div className="flex flex-wrap items-center gap-3.5 py-1">
                    {Object.entries(themeColors).map(([key, theme]) => {
                      const isSelected = shopInfo.themeColor === key;
                      const bgStyle = theme.isRainbow
                        ? 'linear-gradient(135deg, #ef4444, #f97316, #eab308, #22c55e, #3b82f6, #a855f7, #ec4899)'
                        : theme.main;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            applyThemeUpdate({ ...shopInfo, themeColor: key });
                          }}
                          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full relative overflow-hidden transition-all duration-200 flex items-center justify-center cursor-pointer shadow-sm hover:scale-105 active:scale-95 ${
                            isSelected
                              ? 'ring-4 ring-offset-2 ring-slate-400 scale-110 shadow-md'
                              : 'hover:shadow-md'
                          }`}
                          style={{ background: bgStyle }}
                          title={theme.label}
                        >
                          {isSelected && (
                            <Check className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-md" strokeWidth={3} />
                          )}
                        </button>
                      );
                    })}

                    {/* Custom Color Pipette Swatch */}
                    <div className="relative group">
                      <label
                        ref={customSwatchRef}
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-transform duration-150 cursor-pointer shadow-sm relative overflow-hidden ${
                          shopInfo.themeColor === 'custom'
                            ? 'ring-4 ring-offset-2 ring-slate-400 scale-110 shadow-md'
                            : 'hover:scale-105 hover:shadow-md border border-slate-200'
                        }`}
                        style={{
                          background:
                            shopInfo.themeColor === 'custom' && shopInfo.customColorValue
                              ? shopInfo.customColorValue
                              : 'conic-gradient(from 90deg, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)'
                        }}
                        title="กำหนดสีเอง (Custom Color)"
                      >
                        <input
                          ref={(el) => {
                            customColorInputRef.current = el;
                            if (el && !el._hasNativeChangeListener) {
                              el._hasNativeChangeListener = true;
                              el.addEventListener('change', (e) => handleColorCommit(e.target.value));
                            }
                          }}
                          type="color"
                          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                          defaultValue={shopInfo.customColorValue || '#8B5CF6'}
                          onInput={(e) => handleColorDrag(e.target.value)}
                        />
                        <div
                          className={`pointer-events-none z-0 ${
                            shopInfo.themeColor === 'custom'
                              ? 'text-white drop-shadow-md'
                              : 'text-slate-700 bg-white/80 p-1.5 rounded-full backdrop-blur-sm shadow-xs'
                          }`}
                        >
                          {shopInfo.themeColor === 'custom' ? (
                            <Check className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-md" strokeWidth={3} />
                          ) : (
                            <Pipette className="w-4 h-4 sm:w-5 sm:h-5" />
                          )}
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* Mode Selection (Gradient vs Solid) */}
                  <div className="pt-2">
                    <label className="text-xs font-bold text-slate-700 mb-2 block">
                      รูปแบบการแสดงผล (Display Mode)
                    </label>
                    <div className="flex gap-3 max-w-md">
                      <button
                        type="button"
                        onClick={() => applyThemeUpdate({ ...shopInfo, themeMode: 'gradient' })}
                        className={`flex-1 py-2.5 px-4 rounded-xl border-2 transition-all flex items-center justify-center gap-2 font-bold text-xs cursor-pointer ${
                          shopInfo.themeMode !== 'solid'
                            ? 'border-violet-600 bg-violet-50 text-violet-700 shadow-xs'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="w-4 h-4 rounded-full bg-gradient-to-r from-violet-600 to-purple-600" />
                        <span>ไล่เฉดสี (Gradient)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyThemeUpdate({ ...shopInfo, themeMode: 'solid' })}
                        className={`flex-1 py-2.5 px-4 rounded-xl border-2 transition-all flex items-center justify-center gap-2 font-bold text-xs cursor-pointer ${
                          shopInfo.themeMode === 'solid'
                            ? 'border-violet-600 bg-violet-50 text-violet-700 shadow-xs'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="w-4 h-4 rounded-full bg-violet-600" />
                        <span>สีเดียว (Solid)</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      // ซิงค์พิกัดเข้า flower2u_hub_settings สำหรับหน้า VenuesView ทันที
                      const parsed = parseCoordinatesFromInput(shopInfo.gpsLocation) || DEFAULT_FLOWER2U_HUB.coords;
                      const hubPayload = {
                        name: shopInfo.shopName || DEFAULT_FLOWER2U_HUB.name,
                        description: shopInfo.address || DEFAULT_FLOWER2U_HUB.description,
                        coords: parsed,
                        mapLink: shopInfo.mapLink || `https://maps.google.com/?q=${parsed[0]},${parsed[1]}`
                      };
                      try {
                        localStorage.setItem('flower2u_hub_settings', JSON.stringify(hubPayload));
                        window.dispatchEvent(new CustomEvent('flower2u_hub_updated', { detail: hubPayload }));
                      } catch (e) {}

                      saveSystemSettings('shop_info', shopInfo);
                    }}
                    className="px-6 py-2.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-violet-200/50 transition flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Save className="w-4 h-4" />
                    <span>บันทึกข้อมูลร้าน</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 4: INTEGRATIONS & BOTS (การเชื่อมต่อ & บอท) */}
          {/* ============================================================ */}
          {activeCategory === 'integrations' && (
            <div className="space-y-6">
              {/* Google Drive */}
              <div className="bg-white p-6 sm:p-8 rounded-2xl sm:rounded-[2rem] border border-slate-200/80 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                    <HardDrive className="w-5 h-5 text-blue-600" />
                    <span>โฟลเดอร์ Google Drive (จัดเก็บไฟล์)</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      const newFolder = { id: `folder_${Date.now()}`, name: 'โฟลเดอร์ใหม่', type: 'custom', folderId: '' };
                      setDriveFolders([...displayedDriveFolders, newFolder]);
                    }}
                    className="px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-xs font-bold border border-blue-100 transition flex items-center gap-1 cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4" />
                    <span>เพิ่มโฟลเดอร์</span>
                  </button>
                </div>

                <p className="text-xs text-slate-500">
                  เลือกประเภทไฟล์และวางลิงก์หรือ Folder ID สำหรับแต่ละช่องทาง (หากไม่ได้แยกโฟลเดอร์สำหรับรูปสินค้า โปรไฟล์พนักงาน หรือศิลปิน ระบบจะใช้โฟลเดอร์ Assets แทนให้อัตโนมัติ)
                </p>

                <div className="space-y-3">
                  {displayedDriveFolders.map((f, idx) => (
                    <div key={f.id || idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                        <input
                          type="text"
                          value={f.name || ''}
                          onChange={(e) => {
                            const updated = [...displayedDriveFolders];
                            updated[idx] = {...f, name: e.target.value};
                            setDriveFolders(updated);
                          }}
                          placeholder="ชื่อโฟลเดอร์"
                          className="w-full min-w-0 min-h-[44px] font-bold text-xs sm:text-sm bg-transparent border-b border-dashed border-slate-300 focus:outline-none focus:border-[var(--theme-main)]"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
                        <div className="w-full sm:w-52">
                          <StatusDropdown
                            ariaLabel={`ประเภทไฟล์ของโฟลเดอร์ ${f.name || idx + 1}`}
                            value={f.type || 'custom'}
                            onChange={(nextType) => {
                              const matchedOpt = DRIVE_FOLDER_TYPES.find(opt => opt.value === nextType);
                              const shouldAutoName = !f.name?.trim() || f.name.trim() === 'โฟลเดอร์ใหม่';
                              const updated = [...displayedDriveFolders];
                              updated[idx] = {
                                ...f,
                                type: nextType,
                                name: shouldAutoName && matchedOpt && nextType !== 'custom' ? matchedOpt.label : f.name
                              };
                              setDriveFolders(updated);
                            }}
                            options={DRIVE_FOLDER_TYPES}
                            showDot={false}
                            size="sm"
                          />
                        </div>

                        <div className="flex items-center gap-2 flex-1 sm:flex-initial">
                          <input
                            type="text"
                            value={f.folderId || ''}
                            onChange={(e) => {
                              const updated = [...displayedDriveFolders];
                              updated[idx] = {...f, folderId: e.target.value.trim()};
                              setDriveFolders(updated);
                            }}
                            onBlur={(e) => {
                              const normalized = extractGoogleDriveFolderId(e.target.value);
                              if (normalized !== (f.folderId || '')) {
                                const updated = [...displayedDriveFolders];
                                updated[idx] = {...f, folderId: normalized};
                                setDriveFolders(updated);
                              }
                            }}
                            placeholder="วางลิงก์ Google Drive หรือ Folder ID"
                            className="flex-1 min-w-0 min-h-[44px] sm:w-56 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-1 focus:ring-[var(--theme-main)]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const updated = displayedDriveFolders.filter((_, i) => i !== idx);
                              setDriveFolders(updated);
                            }}
                            disabled={f.type === 'inventory' && displayedDriveFolders.filter(item => item.type === 'inventory').length === 1}
                            aria-label={`ลบโฟลเดอร์ ${f.name}`}
                            className="p-2 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 transition cursor-pointer disabled:opacity-30 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const normalizedFolders = displayedDriveFolders.map(folder => ({
                        ...folder,
                        folderId: extractGoogleDriveFolderId(folder?.folderId)
                      }));
                      setDriveFolders(normalizedFolders);
                      saveSystemSettings('drive_folders', normalizedFolders);
                    }}
                    disabled={isSaving}
                    className="px-5 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-violet-200/50 transition flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>บันทึก Google Drive</span>
                  </button>
                </div>
              </div>

              {/* Studio 3D Integration */}
              <div className="bg-white p-6 sm:p-8 rounded-2xl sm:rounded-[2rem] border border-slate-200/80 shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                    <Studio3DIcon className="w-5 h-5 text-violet-600" />
                    <span>การเชื่อมต่อ สตูดิโอ 3D</span>
                  </h2>
                </div>

                <p className="text-xs text-slate-500">
                  กำหนดที่อยู่สำหรับเปิดหน้าออกแบบ 3 มิติ และลิงก์สคริปต์สำหรับดึงรูปพรีวิวและเพลงประกอบวิดีโอจาก Google Drive
                </p>

                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      URL หน้าสตูดิโอ 3D
                    </label>
                    <input
                      type="text"
                      value={studio3dAppUrl || ''}
                      onChange={(e) => setStudio3dAppUrl && setStudio3dAppUrl(e.target.value)}
                      placeholder="/studio-3d-app/"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      URL สคริปต์อ่านรูปและคลังเพลง (Google Apps Script)
                    </label>
                    <input
                      type="url"
                      value={studio3dMediaScriptUrl || ''}
                      onChange={(e) => setStudio3dMediaScriptUrl && setStudio3dMediaScriptUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    disabled={isSaving || isSavingStudio3D}
                    onClick={async () => {
                      const cleanAppUrl = String(studio3dAppUrl || '').trim() || '/studio-3d-app/';
                      const cleanMediaScriptUrl = String(studio3dMediaScriptUrl || '').trim();
                      setIsSavingStudio3D(true);
                      try {
                        if (setStudio3dAppUrl) setStudio3dAppUrl(cleanAppUrl);
                        if (setStudio3dMediaScriptUrl) setStudio3dMediaScriptUrl(cleanMediaScriptUrl);
                        await saveSettingsToSupabase({
                          studio3d_app_url: cleanAppUrl,
                          studio3d_media_script_url: cleanMediaScriptUrl
                        });
                        syncStudio3DConfigToLocalStorage({
                          studio3dAppUrl: cleanAppUrl,
                          studio3dMediaScriptUrl: cleanMediaScriptUrl,
                          driveFolders,
                          assetsDriveFolderId,
                          driveFolderId,
                          uploadScriptUrl: deployUrl || ''
                        });
                        showToast('บันทึกการตั้งค่าสตูดิโอ 3D เรียบร้อยแล้ว', 'success');
                      } catch (err) {
                        showToast('ไม่สามารถบันทึกการตั้งค่าสตูดิโอ 3D ได้ กรุณาลองใหม่อีกครั้ง', 'error');
                      } finally {
                        setIsSavingStudio3D(false);
                      }
                    }}
                    className="px-5 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-violet-200/50 transition flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSavingStudio3D ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>บันทึกการตั้งค่าสตูดิโอ 3D</span>
                  </button>
                </div>
              </div>

              {isAdminUser && (
                <>
                  <LineMultiBotManager
                    staffList={staffList}
                    lineBotQrFolderId={resolvedLineBotQrFolderId}
                    driveUploadUrl={driveUploadUrl || deployUrl || ''}
                    onToast={showToast}
                  />
                  <DiscordWebhookManager onToast={showToast} />
                </>
              )}
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 5: SYSTEM OPTIONS (ตัวเลือกระบบ) */}
          {/* ============================================================ */}
          {activeCategory === 'options' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <ListManager
                  title="หมวดหมู่งาน (Project Categories)"
                  items={projectCategories}
                  onAdd={(val) => setProjectCategories([...projectCategories, val])}
                  onDelete={(idx) => setProjectCategories(projectCategories.filter((_, i) => i !== idx))}
                  placeholder="เพิ่มหมวดหมู่งาน..."
                  icon={Tag}
                  onSave={(newItems) => saveSystemSettings('project_categories', newItems)}
                />

                <ListManager
                  title="หมวดหมู่ค่าใช้จ่าย (Expense Categories)"
                  items={expenseCategories}
                  onAdd={(val) => setExpenseCategories([...expenseCategories, val])}
                  onDelete={(idx) => setExpenseCategories(expenseCategories.filter((_, i) => i !== idx))}
                  placeholder="เพิ่มหมวดหมู่ค่าใช้จ่าย..."
                  icon={DollarSign}
                  onSave={(newItems) => saveSystemSettings('expense_categories', newItems)}
                />

                <SortableListManager
                  title="สถานะดีลงาน (Deal Status)"
                  items={dealStatuses}
                  onUpdate={setDealStatuses} 
                  placeholder="เพิ่มสถานะดีล..."
                  icon={Briefcase}
                  onSave={(newItems) => saveSystemSettings('deal_statuses', newItems)}
                  type="status"
                />

                <SortableListManager
                  title="สถานะขนส่ง (Transport Status)"
                  items={transportStatuses}
                  onUpdate={setTransportStatuses} 
                  placeholder="เพิ่มสถานะขนส่ง..."
                  icon={Truck}
                  onSave={(newItems) => saveSystemSettings('transport_statuses', newItems)}
                  type="transport"
                />

                <SortableListManager
                  title="สถานะการชำระเงิน (Payment Status)"
                  items={paymentStatuses}
                  onUpdate={setPaymentStatuses}
                  placeholder="เพิ่มสถานะการชำระเงิน..."
                  icon={CreditCard}
                  onSave={(newItems) => saveSystemSettings('payment_statuses', newItems)}
                  type="payment"
                />
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* TAB 6: DATABASE & SYNC (ฐานข้อมูล & ซิงค์) */}
          {/* ============================================================ */}
          {activeCategory === 'database' && (
            <div className="bg-white p-6 sm:p-8 rounded-2xl sm:rounded-[2rem] border border-slate-200/80 shadow-sm space-y-6">
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-4">
                <Database className="w-5 h-5 text-violet-600" />
                <span>สถานะฐานข้อมูลและแคช (Database &amp; Storage)</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100">
                  <span className="text-xs font-bold text-emerald-700 tracking-normal block">ฐานข้อมูลออฟไลน์</span>
                  <span className="text-lg font-black text-emerald-950 block mt-1">ข้อมูลในเครื่องพร้อมใช้งาน</span>
                  <p className="text-xs text-emerald-700 mt-1">จัดเก็บข้อมูลโปรเจกต์ คำนวณราคา และพัสดุในเครื่องเพื่อเปิดใช้งานรวดเร็ว</p>
                </div>

                <div className="p-4 bg-violet-50 rounded-2xl border border-violet-100">
                  <span className="text-xs font-bold text-violet-700 tracking-normal block">คลาวด์ซิงค์</span>
                  <span className="text-lg font-black text-violet-950 block mt-1">เชื่อมต่อคลาวด์แล้ว</span>
                  <p className="text-xs text-violet-700 mt-1">ซิงค์ข้อมูลงาน พนักงาน และใบเสนอราคาอัตโนมัติแบบเรียลไทม์</p>
                </div>

                <div className="p-4 bg-slate-100/70 rounded-2xl border border-slate-200/80">
                  <span className="text-xs font-bold text-slate-600 tracking-normal block">ความปลอดภัย</span>
                  <span className="text-lg font-black text-slate-900 block mt-1">Role-Based Guard</span>
                  <p className="text-xs text-slate-600 mt-1">ระบบจำกัดสิทธิ์หน้าจอตามตำแหน่งงาน 100%</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                <h3 className="font-bold text-xs text-slate-700 tracking-normal">ล้างข้อมูลแคชชั่วคราว (Clear Local Cache)</h3>
                <p className="text-xs text-slate-600">
                  หากพบว่าข้อมูลในเครื่องไม่ตรงกับระบบคลาวด์ สามารถล้างแคชเพื่อดึงข้อมูลล่าสุดใหม่ได้
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllLocalDatabase();
                      try {
                        const keysToRemove = [];
                        for (let i = 0; i < localStorage.length; i++) {
                          const key = localStorage.key(i);
                          if (key && (key.startsWith('f2u_') || key === 'nexus_shop_info')) {
                            keysToRemove.push(key);
                          }
                        }
                        keysToRemove.forEach((k) => localStorage.removeItem(k));
                      } catch (e) {}
                      showToast('ล้างแคชเรียบร้อยแล้ว กำลังโหลดข้อมูลใหม่', 'info');
                      setTimeout(() => window.location.reload(), 800);
                    }}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    ล้างแคชและรีเฟรชหน้าเว็บ
                  </button>
                </div>
              </div>
            </div>
          )}

        </section>
      </div>

      {/* Toast Notification */}
      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={handleCloseToast}
        />
      )}

    </div>
  );
}

export default React.memo(Settings);
