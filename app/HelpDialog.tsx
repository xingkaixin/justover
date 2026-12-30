import { platform, Scroll, Text, View, windowSize } from "nsh";
import { Button, Dialog } from "nsh/base";

export interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

export function HelpDialog(props: HelpDialogProps) {
  const showKeyboardHint = platform.idiom !== "phone";
  const compact = () => windowSize().height < 560;

  return (
    <Dialog
      open={props.open}
      animation="fade"
      accessibilityLabel="怎么玩？"
      android={{ statusBarTranslucent: true }}
      onOpenChange={(e) => {
        if (!e.open) props.onClose();
      }}
      backdropStyle={{ backgroundColor: "#39220b63" }}
      style={{
        margin: "auto",
        width: 400,
        maxWidth: "90%",
        maxHeight: "82%",
        flexShrink: 1,
        borderRadius: 22,
        backgroundColor: "#fff9e9",
        padding: compact() ? 18 : 28,
        gap: compact() ? 10 : 14,
        boxShadow: "0 18px 40px #2b16064d",
      }}
    >
      <Text
        style={{
          fontSize: 22,
          fontWeight: "800",
          color: "#202d41",
          textAlign: "center",
        }}
      >
        怎么玩？
      </Text>

      <Scroll style={{ flexShrink: 1 }} scrollbar={false}>
        <View style={{ gap: compact() ? 10 : 14 }}>
          <Text style={{ fontSize: 15, lineHeight: 24, color: "#202d41" }}>
            按住小车往下拉，左右调整方向。
            <Text style={{ fontWeight: "700", color: "#bb2e23" }}>松手立即发车。</Text>
          </Text>

          <Text style={{ fontSize: 15, lineHeight: 24, color: "#202d41" }}>
            想多拉几次，就一直按着。
            <Text style={{ fontWeight: "700", color: "#bb2e23" }}>往上推会锁住车轮</Text>
            ，保留刚才的蓄力。推回一段就能再拉。
          </Text>

          <Text style={{ fontSize: 15, lineHeight: 24, color: "#202d41" }}>
            车尾完全越过红线才算成功，越近越好。直行时最多能越线 12
            厘米。前轮越过桌沿或车轮冲出侧边虚线，本局无成绩。
          </Text>

          <Text style={{ fontSize: 15, lineHeight: 24, color: "#202d41" }}>
            车库里可以选场地和车型。每种搭配单独记录最佳成绩，车漆和车号不影响手感。
          </Text>

          <If when={showKeyboardHint}>
            <Text style={{ fontSize: 13.5, lineHeight: 21, color: "#575661" }}>
              按住空格蓄力，按住 ↑ 推回，← → 瞄准。松开空格发车，Esc 取消。
            </Text>
          </If>
        </View>
      </Scroll>

      <View style={{ alignItems: "center", marginTop: 4 }}>
        <Button
          testID="close-help"
          onPress={props.onClose}
          style={{
            height: 46,
            paddingHorizontal: 40,
            borderRadius: 9999,
            backgroundColor: "#22334c",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 4px 0 #0d1829, 0 6px 12px #5127004d",
            cursor: "pointer",
          }}
          activeStyle={{ translate: [0, 2], boxShadow: "0 1px 0 #0d1829" }}
        >
          <Text style={{ fontSize: 17, fontWeight: "700", color: "#ffffff" }}>知道了</Text>
        </Button>
      </View>
    </Dialog>
  );
}
