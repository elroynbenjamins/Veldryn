# Veldryn enemy family artwork

Copy the `apps/` directory into the repository root, preserving paths. All ten canonical family IDs in `apps/mobile/src/content/enemy-families.ts` have an individual lossless transparent WebP. The 128px canvas is a proposed 3x-density export for the existing 40x40 logical icon slot, not a pre-existing family artwork standard. ORC is reserved for future content and stays hidden until its existing release filter permits it.

## Bestiary integration
In `apps/mobile/src/screens/BestiaryScreen.tsx`, add `Image` to the existing react-native imports and add:

```tsx
import {ENEMY_FAMILY_ARTWORK} from '../content/enemy-family-artwork';
```

Replace the existing type icon element (`◆` for known families and `?` for unknown families) with:

```tsx
<View style={s.typeIcon}>
  {family.known ? (
    <Image source={ENEMY_FAMILY_ARTWORK[family.id]}
      style={{width:40,height:40}} resizeMode="contain"
      accessible={false} />
  ) : <Text style={s.typeMark}>?</Text>}
</View>
```

Keep discovery, mastery, row layout and release filters unchanged. Unknown types must not reveal their family crest. Run the existing mobile typecheck and verify the Bestiary Types tab on Android and iOS before release. The registry and integration snippet are supplied but have not been committed or device-tested.
