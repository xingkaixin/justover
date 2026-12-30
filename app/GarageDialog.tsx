import { effect, Image, Keyboard, keyboardFrame, Scroll, signal, Text, View, windowSize } from "nsh";
import { Button, Checkbox, Dialog, Input } from "nsh/base";
import { Haptics, InputAccessoryView } from "nsh/mobile";
import { models, surfaces, tuning, type Model, type Surface } from "../src/tuning";
import { modelKeys, surfaceKeys, type GarageSetup } from "./garageStore";
import { liveryUrl, paintKeys, paintSwatchColor, type Paint } from "./livery";
import { CheckMarkIcon, CloseIcon } from "./Icons";
import mapleTex from "../public/maple.webp";
import iceTex from "../public/ice.webp";
import feltTex from "../public/felt.webp";

const surfaceTexture: Record<Surface, typeof mapleTex> = {
  wood: mapleTex,
  ice: iceTex,
  felt: feltTex,
};

const surfaceFallbackColor: Record<Surface, string> = {
  wood: "#e7b782",
  ice: "#a1cfe6",
  felt: "#136a53",
};

export interface GarageDialogProps {
  open: boolean;
  setup: GarageSetup;
  onClose: () => void;
  onSave: (next: GarageSetup) => void;
}

export function GarageDialog(props: GarageDialogProps) {
  const draftSurface = signal<Surface>(props.setup.surface);
  const draftShuffle = signal<boolean>(props.setup.shuffle);
  const draftModel = signal<Model>(props.setup.model);
  const draftPaint = signal<Paint>(props.setup.paint);
  const draftNumber = signal<string>(props.setup.number);

  effect(() => {
    if (props.open) {
      const s = props.setup;
      draftSurface.set(s.surface);
      draftShuffle.set(s.shuffle);
      draftModel.set(s.model);
      draftPaint.set(s.paint);
      draftNumber.set(s.number);
    }
  });

  const compact = () => windowSize().width < 460 || windowSize().height < 690;
  const swatchSize = () => (windowSize().width < 400 ? 31 : 35);

  const rangeText = () =>
    `拉满一次约跑 ${tuning(draftSurface(), draftModel()).range.toFixed(1)} 米`;

  const handleSave = () => {
    const cleanNum = draftNumber().replace(/[^0-9]/g, "").slice(0, 2);
    if (!cleanNum) return;
    Keyboard.dismiss();
    Haptics.impact("light");
    props.onSave({
      surface: draftSurface(),
      shuffle: draftShuffle(),
      model: draftModel(),
      paint: draftPaint(),
      number: cleanNum,
    });
  };

  return (
    <Dialog
      open={props.open}
      animation="fade"
      accessibilityLabel="车库"
      android={{ statusBarTranslucent: true }}
      onOpenChange={(e) => {
        if (!e.open) {
          Keyboard.dismiss();
          props.onClose();
        }
      }}
      backdropStyle={{ backgroundColor: "#39220b63" }}
      style={{
        margin: "auto",
        width: 456,
        maxWidth: "94%",
        maxHeight: "82%",
        flexShrink: 1,
        marginBottom: keyboardFrame().height > 0 ? keyboardFrame().height + 12 : "auto",
        borderRadius: 22,
        backgroundColor: "#fff9e9",
        paddingTop: compact() ? 14 : 20,
        paddingBottom: compact() ? 18 : 24,
        paddingHorizontal: compact() ? 16 : 24,
        boxShadow: "0 18px 40px #2b16064d",
      }}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text style={{ fontSize: compact() ? 20 : 22, fontWeight: "800", color: "#202d41" }}>
          车库
        </Text>
        <Button
          testID="close-garage"
          accessibilityLabel="取消"
          onPress={() => {
            Keyboard.dismiss();
            props.onClose();
          }}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: "center",
            justifyContent: "center",
          }}
          hoverStyle={{ backgroundColor: "#efe7d5" }}
          activeStyle={{ opacity: 0.7 }}
        >
          <CloseIcon size={22} color="#202d41" />
        </Button>
      </View>

      <Scroll style={{ flexShrink: 1 }} scrollbar={false}>
        {/* Surface section */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: compact() ? 12 : 18,
            marginBottom: 8,
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#202d41" }}>场地</Text>
          <Checkbox
            testID="shuffle-checkbox"
            checked={draftShuffle()}
            onChange={({ checked }) => {
              Haptics.selection();
              draftShuffle.set(checked);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 7, cursor: "pointer" }}
            indicatorStyle={{
              width: 18,
              height: 18,
              borderRadius: 5,
              borderWidth: 2,
              borderColor: draftShuffle() ? "#22334c" : "#8b8372",
              backgroundColor: draftShuffle() ? "#22334c" : "#fff9e9",
              alignItems: "center",
              justifyContent: "center",
            }}
            indicator={
              <If when={draftShuffle()}>
                <CheckMarkIcon size={13} color="#ffffff" />
              </If>
            }
          >
            <Text style={{ fontSize: 14, color: "#445062" }}>每局随机场地</Text>
          </Checkbox>
        </View>

        <View style={{ flexDirection: "row", gap: 9 }}>
          <Each of={surfaceKeys}>
            {(key) => {
              const surface = surfaces[key()];
              const selected = () => draftSurface() === key();
              return (
                <Button
                  testID={`surface-${key()}`}
                  selected={selected()}
                  accessibilityLabel={surface.name}
                  onPress={() => {
                    Haptics.selection();
                    draftSurface.set(key());
                    draftShuffle.set(false);
                  }}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: selected() ? "#25364e" : "transparent",
                    backgroundColor: selected() ? "#ffe6a1" : "#efe7d5",
                    paddingTop: 6,
                    paddingHorizontal: 5,
                    paddingBottom: 9,
                    gap: 3,
                    cursor: "pointer",
                  }}
                  activeStyle={{ opacity: 0.85 }}
                >
                  <View
                    style={{
                      width: "100%",
                      height: compact() ? 30 : 36,
                      borderRadius: 8,
                      overflow: "hidden",
                      marginBottom: 3,
                      backgroundColor: surfaceFallbackColor[key()],
                    }}
                  >
                    <Image
                      src={surfaceTexture[key()]}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#202d41" }}>
                    {surface.name}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: "500", color: "#495465" }}>
                    {surface.feel}
                  </Text>
                </Button>
              );
            }}
          </Each>
        </View>

        {/* Model section */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: compact() ? 14 : 18,
            marginBottom: 8,
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#202d41" }}>车型</Text>
          <Text style={{ fontSize: 14, color: "#445062" }}>{rangeText()}</Text>
        </View>

        <View style={{ flexDirection: "row", gap: 9 }}>
          <Each of={modelKeys}>
            {(key) => {
              const model = models[key()];
              const selected = () => draftModel() === key();
              return (
                <Button
                  testID={`model-${key()}`}
                  selected={selected()}
                  accessibilityLabel={model.name}
                  onPress={() => {
                    Haptics.selection();
                    draftModel.set(key());
                  }}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: selected() ? "#25364e" : "transparent",
                    backgroundColor: selected() ? "#ffe6a1" : "#efe7d5",
                    paddingTop: 6,
                    paddingHorizontal: 5,
                    paddingBottom: 9,
                    gap: 3,
                    cursor: "pointer",
                  }}
                  activeStyle={{ opacity: 0.85 }}
                >
                  <View
                    style={{
                      height: compact() ? 82 : 98,
                      width: "100%",
                      alignItems: "center",
                      justifyContent: "center",
                      marginVertical: 2,
                    }}
                  >
                    <If when={Boolean(liveryUrl(key(), draftPaint(), draftNumber() || "0"))}>
                      <Image
                        src={liveryUrl(key(), draftPaint(), draftNumber() || "0") ?? ""}
                        style={{
                          width: compact() ? 48 : 56,
                          height: compact() ? 80 : 96,
                          objectFit: "contain",
                          rotate: "16deg",
                          filter: "drop-shadow(1px 3px 2px #3219094d)",
                        }}
                      />
                    </If>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: "#202d41" }}>
                    {model.name}
                  </Text>
                  <Text style={{ fontSize: 12.5, fontWeight: "500", color: "#495465" }}>
                    {model.feel}
                  </Text>
                </Button>
              );
            }}
          </Each>
        </View>

        {/* Paint + Car number row */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: compact() ? 10 : 16,
            marginTop: compact() ? 14 : 18,
            marginBottom: 8,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#202d41" }}>车漆</Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                height: 40,
                marginTop: 7,
                gap: 3,
              }}
            >
              <Each of={paintKeys}>
                {(paint) => {
                  const selected = () => draftPaint() === paint();
                  return (
                    <Button
                      testID={`paint-${paint()}`}
                      selected={selected()}
                      accessibilityLabel={paint()}
                      onPress={() => {
                        Haptics.selection();
                        draftPaint.set(paint());
                      }}
                      style={{
                        width: swatchSize(),
                        height: swatchSize(),
                        borderRadius: 9999,
                        backgroundColor: paintSwatchColor(paint()),
                        borderWidth: 2,
                        borderColor: "#fff9e9",
                        outlineWidth: selected() ? 2 : 0,
                        outlineColor: "#22334c",
                        boxShadow: "inset 0 -4px 2px #361a343d",
                        cursor: "pointer",
                      }}
                      activeStyle={{ scale: 0.92 }}
                    />
                  );
                }}
              </Each>
            </View>
          </View>

          <View style={{ alignItems: "flex-start" }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#202d41" }}>车号</Text>
            <Input
              testID="car-number-input"
              accessibilityLabel="车号"
              value={draftNumber()}
              maxLength={2}
              selectTextOnFocus
              keyboardType="number-pad"
              returnKeyType="done"
              ios={{ inputAccessoryViewID: "car-number-bar" }}
              onChange={({ value }) => {
                draftNumber.set(value.replace(/[^0-9]/g, "").slice(0, 2));
              }}
              onSubmit={handleSave}
              style={{
                marginTop: 7,
                width: compact() ? 56 : 66,
                height: 40,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: "#c8bea9",
                backgroundColor: "#ffffff",
                color: "#1e2d42",
                fontSize: 22,
                fontWeight: "900",
                fontStyle: "italic",
                textAlign: "center",
              }}
            />
            <InputAccessoryView
              nativeID="car-number-bar"
              style={{
                backgroundColor: "#f3ede0",
                borderTopWidth: 1,
                borderTopColor: "#dcd3c1",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "flex-end",
                  paddingHorizontal: 16,
                  paddingVertical: 8,
                }}
              >
                <Button onPress={() => Keyboard.dismiss()} activeStyle={{ opacity: 0.6 }}>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: "#22334c" }}>完成</Text>
                </Button>
              </View>
            </InputAccessoryView>
          </View>
        </View>
      </Scroll>

      {/* Save button */}
      <Button
        testID="save-garage"
        onPress={handleSave}
        disabled={draftNumber().replace(/[^0-9]/g, "").length === 0}
        style={{
          marginTop: compact() ? 12 : 18,
          height: compact() ? 44 : 48,
          borderRadius: 9999,
          backgroundColor: "#22334c",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 3px 0 #121b29",
          cursor: "pointer",
        }}
        activeStyle={{ translate: [0, 2], boxShadow: "0 1px 0 #121b29" }}
        disabledStyle={{ opacity: 0.5 }}
      >
        <Text style={{ fontSize: 17, fontWeight: "700", color: "#ffffff" }}>上赛道</Text>
      </Button>
    </Dialog>
  );
}
