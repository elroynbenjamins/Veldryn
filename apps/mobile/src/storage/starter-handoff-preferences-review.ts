import AsyncStorage from '@react-native-async-storage/async-storage';
import {createStarterHandoffPreferenceStore} from '../core/starter-handoff-preferences-review';
export const starterHandoffPreferences=createStarterHandoffPreferenceStore(AsyncStorage);
