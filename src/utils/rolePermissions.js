/**
 * Centralized Role & Action Permissions Resolver
 * Single source of truth for page access and action permissions:
 * - canEditPricing (can_edit_pricing)
 * - canDeleteProject (can_delete_project)
 * - canBorrowTools (can_borrow_tools)
 * - canManageUsers (can_manage_users)
 * - canManageTasks (can_manage_tasks)
 * - canManageTutorials (can_manage_tutorials)
 * - canManageCash (Admin/Accountant, can_manage_users, or Finance page)
 *
 * Fail-closed: when userProfile is missing, all permissions return false.
 */

const ADMIN_ROLE_NAMES = new Set([
  'admin',
  'owner',
  'system administrator',
  'administrator',
  'ผู้ดูแลระบบ'
]);

const ACCOUNTANT_ROLE_NAMES = new Set([
  'accountant',
  'ฝ่ายบัญชี'
]);

function findRoleConfig(rawRole, permissionMatrix) {
  if (!rawRole || !permissionMatrix || typeof permissionMatrix !== 'object') {
    return null;
  }
  if (permissionMatrix[rawRole]) return permissionMatrix[rawRole];
  const normalized = rawRole.toLowerCase();
  const matchedKey = Object.keys(permissionMatrix).find((k) => k.toLowerCase() === normalized);
  return matchedKey ? permissionMatrix[matchedKey] : null;
}

export function resolveRolePermissions(userProfile, permissionMatrix = null, serverCapabilities = null) {
  if (!userProfile || typeof userProfile !== 'object') {
    return {
      isAdmin: false,
      canEditPricing: false,
      canDeleteProject: false,
      canBorrowTools: false,
      canManageUsers: false,
      canManageTasks: false,
      canManageTutorials: false,
      canManageCash: false,
      allowedPages: []
    };
  }

  const rawRole = String(userProfile.role || '').trim();
  const normalizedRole = rawRole.toLowerCase();
  const isAdmin = ADMIN_ROLE_NAMES.has(normalizedRole);
  const isAccountant = ACCOUNTANT_ROLE_NAMES.has(normalizedRole);

  const roleConfig = findRoleConfig(rawRole, permissionMatrix);

  const allowedPages = Array.isArray(roleConfig?.allowed_pages)
    ? roleConfig.allowed_pages
    : (Array.isArray(userProfile.allowedPages) ? userProfile.allowedPages : []);

  const hasFinancePage = allowedPages.some(
    (page) => String(page || '').trim().toLowerCase() === 'finance'
  );

  const canManageUsers = Boolean(
    isAdmin ||
    userProfile.can_manage_users === true ||
    roleConfig?.can_manage_users === true
  );

  const canEditPricing = Boolean(
    isAdmin ||
    (roleConfig
      ? roleConfig.can_edit_pricing === true
      : (userProfile.can_edit_pricing === true || isAccountant))
  );

  const canDeleteProject = Boolean(
    isAdmin ||
    (roleConfig
      ? roleConfig.can_delete_project === true
      : userProfile.can_delete_project === true)
  );

  const canBorrowTools = Boolean(
    isAdmin ||
    (roleConfig
      ? roleConfig.can_borrow_tools === true
      : (userProfile.can_borrow_tools !== undefined
          ? userProfile.can_borrow_tools === true
          : !isAccountant))
  );

  const canManageTasks = Boolean(
    isAdmin ||
    (roleConfig
      ? roleConfig.can_manage_tasks === true
      : userProfile.can_manage_tasks === true)
  );

  const canManageTutorials = Boolean(
    isAdmin ||
    (roleConfig
      ? roleConfig.can_manage_tutorials === true
      : userProfile.can_manage_tutorials === true)
  );

  const canManageCash = Boolean(
    isAdmin ||
    isAccountant ||
    userProfile.can_manage_cash === true ||
    serverCapabilities?.can_manage_cash === true ||
    canManageUsers ||
    hasFinancePage
  );

  return {
    isAdmin,
    canEditPricing,
    canDeleteProject,
    canBorrowTools,
    canManageUsers,
    canManageTasks,
    canManageTutorials,
    canManageCash,
    allowedPages
  };
}
