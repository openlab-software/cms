import { requestSite, type AccessRules } from '@cms/service-kit';

export const identityAccess: AccessRules = {
  'AccessService.ListMySites': 'signed-in',
  'AccessService.RecordLogin': 'signed-in',
  'UserService.ListUsers': requestSite,
  'UserService.InviteUser': requestSite,
  'UserService.ChangeUserRole': requestSite,
  'UserService.RemoveUser': requestSite,
  'UserService.ResetUserPassword': requestSite,
  'UserService.ListPeople': requestSite,
};
