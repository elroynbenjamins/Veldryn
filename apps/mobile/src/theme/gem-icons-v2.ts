import type {ImageSourcePropType} from 'react-native';

const refined:Readonly<Record<string,ImageSourcePropType>>={
  stat2_might:require('../../assets/gems-v2/refined/might.png'),
  stat2_vitality:require('../../assets/gems-v2/refined/vitality.png'),
  stat2_fortitude:require('../../assets/gems-v2/refined/fortitude.png'),
  stat2_ferocity:require('../../assets/gems-v2/refined/ferocity.png'),
  stat2_sharpness:require('../../assets/gems-v2/refined/sharpness.png'),
  stat2_swift:require('../../assets/gems-v2/refined/swift.png'),
  stat2_potent:require('../../assets/gems-v2/refined/potent.png'),
  effect2_momentum:require('../../assets/gems-v2/refined/momentum.png'),
  effect2_execution:require('../../assets/gems-v2/refined/execution.png'),
  effect2_predator:require('../../assets/gems-v2/refined/predator.png'),
  effect2_ruin:require('../../assets/gems-v2/refined/ruin.png'),
  effect2_bulwark:require('../../assets/gems-v2/refined/bulwark.png'),
  effect2_aegis:require('../../assets/gems-v2/refined/aegis.png'),
  effect2_last_stand:require('../../assets/gems-v2/refined/last_stand.png'),
  effect2_retaliation:require('../../assets/gems-v2/refined/retaliation.png'),
  effect2_mercy:require('../../assets/gems-v2/refined/mercy.png'),
  effect2_benediction:require('../../assets/gems-v2/refined/benediction.png'),
  effect2_guardians_gift:require('../../assets/gems-v2/refined/guardians_gift.png'),
  effect2_sustenance:require('../../assets/gems-v2/refined/sustenance.png'),
  effect2_cadence:require('../../assets/gems-v2/refined/cadence.png'),
  effect2_opportunist:require('../../assets/gems-v2/refined/opportunist.png'),
};

const unrefined:Readonly<Record<string,ImageSourcePropType>>={
  stat2_might:require('../../assets/gems-v2/unrefined/unrefined_might.png'),
  stat2_vitality:require('../../assets/gems-v2/unrefined/unrefined_vitality.png'),
  stat2_fortitude:require('../../assets/gems-v2/unrefined/unrefined_fortitude.png'),
  stat2_ferocity:require('../../assets/gems-v2/unrefined/unrefined_ferocity.png'),
  stat2_sharpness:require('../../assets/gems-v2/unrefined/unrefined_sharpness.png'),
  stat2_swift:require('../../assets/gems-v2/unrefined/unrefined_swift.png'),
  stat2_potent:require('../../assets/gems-v2/unrefined/unrefined_potent.png'),
  effect2_momentum:require('../../assets/gems-v2/unrefined/unrefined_momentum.png'),
  effect2_execution:require('../../assets/gems-v2/unrefined/unrefined_execution.png'),
  effect2_predator:require('../../assets/gems-v2/unrefined/unrefined_predator.png'),
  effect2_ruin:require('../../assets/gems-v2/unrefined/unrefined_ruin.png'),
  effect2_bulwark:require('../../assets/gems-v2/unrefined/unrefined_bulwark.png'),
  effect2_aegis:require('../../assets/gems-v2/unrefined/unrefined_aegis.png'),
  effect2_last_stand:require('../../assets/gems-v2/unrefined/unrefined_last_stand.png'),
  effect2_retaliation:require('../../assets/gems-v2/unrefined/unrefined_retaliation.png'),
  effect2_mercy:require('../../assets/gems-v2/unrefined/unrefined_mercy.png'),
  effect2_benediction:require('../../assets/gems-v2/unrefined/unrefined_benediction.png'),
  effect2_guardians_gift:require('../../assets/gems-v2/unrefined/unrefined_guardians_gift.png'),
  effect2_sustenance:require('../../assets/gems-v2/unrefined/unrefined_sustenance.png'),
  effect2_cadence:require('../../assets/gems-v2/unrefined/unrefined_cadence.png'),
  effect2_opportunist:require('../../assets/gems-v2/unrefined/unrefined_opportunist.png'),
};

export function gemIconSourceV2(familyId:string,raw:boolean):ImageSourcePropType|undefined{
  return raw?unrefined[familyId]:refined[familyId];
}
