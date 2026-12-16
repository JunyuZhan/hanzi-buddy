import { describe, expect, it } from 'vitest';
import { injectPermissions } from '../scripts/inject-permissions.mjs';

const baseManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="test" />
</manifest>
`;

describe('Android 清单权限注入', () => {
  it('录音所需的全部权限都要声明', () => {
    const { xml } = injectPermissions(baseManifest);
    // Capacitor 8 的 WebView 为 AUDIO_CAPTURE 同时申请这两个权限，
    // 缺任意一个都会导致整组 getUserMedia 被拒（Permission denied）。
    expect(xml).toContain('android.permission.RECORD_AUDIO');
    expect(xml).toContain('android.permission.MODIFY_AUDIO_SETTINGS');
    expect(xml).toContain('android.permission.INTERNET');
  });

  it('重复注入保持幂等，不产生重复权限', () => {
    const first = injectPermissions(baseManifest).xml;
    const second = injectPermissions(first);
    expect(second.changed).toBe(false);
    expect(second.xml).toBe(first);
  });
});
