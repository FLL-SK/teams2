import { Settings } from '../../_generated/graphql';
import { SettingsData } from '../../models';
import { AddressMapper } from './address.mapper';
import { MapperOutput } from './mapper-output';

function toSettings(data: SettingsData): Settings;
function toSettings(data: SettingsData | null | undefined): Settings | null;
function toSettings(data: SettingsData | null | undefined): Settings | null {
  if (!data) {
    return null;
  }
  const u: MapperOutput<Settings> = {
    id: data._id,
    appLogoUrl: data.appLogoUrl,
    organization: AddressMapper.toAddress(data.organization),
    sysEmail: data.sysEmail,
    emailFrom: data.emailFrom,
    billingEmail: data.billingEmail,
    privacyPolicyUrl: data.privacyPolicyUrl,
  };
  return u;
}

export const SettingsMapper = { toSettings };
