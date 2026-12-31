import { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, ImageBackground, Animated, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { warded, wardedFonts } from '../../theme-warded';
import type { DialogueNode, DialogueLine } from '../../../engine/src/warded/campaign-types';
import { SCENE_IMAGES, SPRITES } from '../../assets';
import { playSfx } from '../../hooks/useAudio';
import { usePrefs } from '../../hooks/usePrefs';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

const SPEAKER_COLORS: Record<string, string> = {
  arlen: '#FFD740',
  arlen_young: '#FFD740',
  jardir: '#FF6B6B',
  rojer: '#A98BFF',
  leesha: '#69F0AE',
  leesha_young: '#69F0AE',
  jardir_young: '#FF6B6B',
  rojer_young: '#A98BFF',
  jeph: '#BCAAA4',
  silvy: '#F8BBD0',
  ragen: '#42A5F5',
  narrator: '#90A4AE',
  refugee: '#BCAAA4',
  bruna: '#CE93D8',
  drillmaster: '#FF8A65',
  arrick: '#FFA726',
  inevera: '#F48FB1',
};

const SPEAKER_NAMES: Record<string, string> = {
  arlen: 'Arlen',
  arlen_young: 'Arlen',
  jardir: 'Jardir',
  rojer: 'Rojer',
  leesha: 'Leesha',
  leesha_young: 'Leesha',
  jardir_young: 'Jardir',
  rojer_young: 'Rojer',
  jeph: 'Jeph Bales',
  silvy: 'Silvy Bales',
  ragen: 'Ragen',
  narrator: '',
  refugee: 'Réfugié',
  bruna: 'Bruna',
  drillmaster: 'Maître instructeur',
  arrick: 'Arrick',
  inevera: 'Inevera',
};

const EMOTION_ICONS: Record<string, string> = {
  scared: '😨', angry: '😠', determined: '💪', sad: '😢', hopeful: '✨',
};

interface Props {
  nodes: DialogueNode[];
  /** Titre affiché en haut : événement du jour, par exemple. */
  title?: string;
  onChoice?: (choiceId: string) => void;
  onComplete: () => void;
  resourceSummary?: { wood: number; ink: number; food: number; hp: number; maxHp: number; ap: number } | null;
}

interface Step {
  node: DialogueNode;
  line: DialogueLine;
  isChoice: boolean;
}

/** Met les répliques à la suite, dans l'ordre de lecture, pour pouvoir avancer et reculer. */
function toSteps(nodes: DialogueNode[]): Step[] {
  const steps: Step[] = [];
  const seen = new Set<string>();
  let index = 0;
  while (index >= 0 && index < nodes.length && !seen.has(nodes[index].id)) {
    const node = nodes[index];
    seen.add(node.id);
    node.lines.forEach((line, i) => {
      steps.push({ node, line, isChoice: i === node.lines.length - 1 && !!node.choices?.length });
    });
    index = node.nextNodeId ? nodes.findIndex(n => n.id === node.nextNodeId) : index + 1;
  }
  return steps;
}

const TYPEWRITER_MS = 18;

export default function DialogueOverlay({ nodes, title, onChoice, onComplete, resourceSummary }: Props) {
  const insets = useSafeAreaInsets();
  const { instantText } = usePrefs();
  const steps = useMemo(() => toSteps(nodes), [nodes]);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const furthest = useRef(-1); // les répliques déjà lues s'affichent d'un coup
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const spriteAnim = useRef(new Animated.Value(0)).current;

  const step = steps[index];
  const fullText = step?.line.text ?? '';
  const isTyping = shown < fullText.length;
  const showChoices = !!step?.isChoice && !isTyping;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, [fadeAnim]);

  // Une seule minuterie par réplique
  useEffect(() => {
    if (instantText || index <= furthest.current) {
      setShown(fullText.length);
      return;
    }
    setShown(0);
    const timer = setInterval(() => {
      setShown(n => {
        if (n + 1 >= fullText.length) clearInterval(timer);
        return Math.min(fullText.length, n + 1);
      });
    }, TYPEWRITER_MS);
    return () => clearInterval(timer);
  }, [index, fullText, instantText]);

  const speaker = step?.line.speaker;
  useEffect(() => {
    spriteAnim.setValue(0);
    Animated.spring(spriteAnim, { toValue: 1, friction: 8, tension: 40, useNativeDriver: true }).start();
  }, [speaker, spriteAnim]);

  if (!step) return null;

  const goTo = (next: number) => {
    furthest.current = Math.max(furthest.current, index);
    setIndex(next);
  };

  const handleTap = () => {
    if (isTyping) { furthest.current = index; setShown(fullText.length); return; }
    if (showChoices) return;
    playSfx('text_advance');
    if (index + 1 < steps.length) goTo(index + 1);
    else onComplete();
  };

  // « Passer » s'arrête toujours au prochain choix : il a des conséquences sur la partie
  const handleSkip = () => {
    const choice = steps.findIndex((s, i) => i >= index && s.isChoice);
    if (choice < 0) { onComplete(); return; }
    furthest.current = choice;
    if (choice === index) setShown(fullText.length);
    else setIndex(choice);
  };

  const { node, line } = step;
  const isNarrator = line.speaker === 'narrator';
  const speakerColor = SPEAKER_COLORS[line.speaker] ?? warded.text;
  const speakerName = SPEAKER_NAMES[line.speaker] ?? line.speaker;
  const emotionIcon = line.emotion ? EMOTION_ICONS[line.emotion] ?? '' : '';
  const sprite = SPRITES[line.speaker];
  const sceneImage = node.background ? SCENE_IMAGES[node.background] : null;
  const otherSpeakers = [...new Set(node.lines.map(l => l.speaker))]
    .filter(s => s !== 'narrator' && s !== line.speaker && SPRITES[s])
    .slice(0, 2);

  return (
    <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
      {sceneImage ? (
        <ImageBackground source={sceneImage} style={StyleSheet.absoluteFill} resizeMode="cover">
          <View style={styles.sceneOverlay} />
        </ImageBackground>
      ) : (
        <View style={styles.backdrop} />
      )}

      <TouchableOpacity
        style={styles.tapArea}
        activeOpacity={1}
        onPress={handleTap}
        accessibilityRole="button"
        accessibilityLabel={`${speakerName ? `${speakerName} : ` : ''}${fullText}`}
        accessibilityHint={showChoices ? 'Choisis une réponse ci-dessous' : 'Touche pour continuer'}
      >
        <View style={styles.spriteArea}>
          {!isNarrator && otherSpeakers.map((s, i) => (
            <View key={s} style={[styles.bgSpriteContainer, i === 0 ? styles.bgSpriteLeft : styles.bgSpriteRight]}>
              <Image source={SPRITES[s]} style={styles.bgSprite} />
            </View>
          ))}
          {!isNarrator && sprite && (
            <Animated.View style={[styles.activeSpriteContainer, {
              transform: [
                { translateY: spriteAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
                { scale: spriteAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
              ],
              opacity: spriteAnim,
            }]}>
              <View style={[styles.spriteFrame, { borderColor: speakerColor + 'B0' }]}>
                <Image source={sprite} style={styles.activeSprite} />
              </View>
            </Animated.View>
          )}
        </View>

        <View style={[styles.dialogueBox, { paddingBottom: 14 + insets.bottom }]}>
          {!!speakerName && (
            <View style={[styles.nameTag, { borderColor: speakerColor, backgroundColor: speakerColor + '15' }]}>
              <Text style={[styles.nameText, { color: speakerColor }]}>
                {emotionIcon ? `${emotionIcon} ` : ''}{speakerName}
              </Text>
            </View>
          )}

          <Text style={[styles.dialogueText, isNarrator && styles.narratorText]}>
            {fullText.slice(0, shown)}
            {/* Le reste du texte, invisible, garde la mise en page stable pendant la frappe */}
            <Text style={{ color: 'transparent' }}>{fullText.slice(shown)}</Text>
          </Text>

          {showChoices ? (
            <View style={styles.choicesContainer}>
              {resourceSummary && (
                <View style={styles.summary}>
                  <Text style={[styles.summaryText, { color: warded.wood }]}>🪵 {resourceSummary.wood}</Text>
                  <Text style={[styles.summaryText, { color: warded.ink }]}>🖋 {resourceSummary.ink}</Text>
                  <Text style={[styles.summaryText, { color: warded.food }]}>🍞 {resourceSummary.food}</Text>
                  <Text style={styles.summaryText}>PV {resourceSummary.hp}/{resourceSummary.maxHp}</Text>
                  <Text style={styles.summaryText}>PA {resourceSummary.ap}</Text>
                </View>
              )}
              {node.choices!.map(choice => (
                <TouchableOpacity
                  key={choice.id}
                  style={styles.choiceBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`${choice.label}. ${choice.hint}`}
                  onPress={() => { playSfx('choice'); onChoice?.(choice.id); }}
                >
                  <Text style={styles.choiceLabel}>{choice.label}</Text>
                  <Text style={styles.choiceHint}>{choice.hint}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text style={styles.tapHint}>{isTyping ? ' ' : 'Touche pour continuer ▶'}</Text>
          )}
        </View>
      </TouchableOpacity>

      <View style={[styles.topBar, { top: insets.top + 8 }]} pointerEvents="box-none">
        {index > 0 ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Réplique précédente" style={styles.topBtn} onPress={() => goTo(index - 1)}>
            <Text style={styles.topBtnText}>◂ Revenir</Text>
          </TouchableOpacity>
        ) : <View />}
        {!showChoices && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Passer le dialogue" style={styles.topBtn} onPress={handleSkip}>
            <Text style={styles.topBtnText}>Passer ▸▸</Text>
          </TouchableOpacity>
        )}
      </View>
      {!!title && (
        <View style={[styles.titleBar, { top: insets.top + 62 }]} pointerEvents="none">
          <Text style={styles.titleText}>{title}</Text>
        </View>
      )}
    </Animated.View>
  );
}

const SPRITE_HEIGHT = SCREEN_H * 0.42;
const TEXTBOX_HEIGHT = SCREEN_H * 0.32;

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  tapArea: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5,5,15,0.92)',
  },
  sceneOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },

  // --- Sprite area (top 55% of screen) ---
  spriteArea: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 0,
  },
  activeSpriteContainer: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 10,
  },
  spriteFrame: {
    borderWidth: 4,
    borderColor: '#8B6914',
    borderRadius: 8,
    shadowColor: '#5a4000',
    shadowOpacity: 0.6,
    shadowRadius: 8,
    shadowOffset: { width: 2, height: 2 },
    elevation: 8,
    backgroundColor: '#2a1a08',
    overflow: 'hidden',
  },
  activeSprite: {
    width: SCREEN_W * 0.5,
    height: SPRITE_HEIGHT * 0.9,
    resizeMode: 'cover',
  },
  bgSpriteContainer: {
    position: 'absolute',
    bottom: 0,
    zIndex: 5,
    opacity: 0.35,
  },
  bgSpriteLeft: {
    left: -10,
  },
  bgSpriteRight: {
    right: -10,
  },
  bgSprite: {
    width: SCREEN_W * 0.35,
    height: SPRITE_HEIGHT * 0.75,
    resizeMode: 'contain',
  },

  // --- Text box (bottom 32%) ---
  dialogueBox: {
    backgroundColor: 'rgba(10,10,20,0.92)',
    borderTopWidth: 2,
    borderTopColor: warded.accent + '60',
    paddingHorizontal: 20,
    paddingVertical: 14,
    paddingTop: 18,
    minHeight: TEXTBOX_HEIGHT,
    gap: 8,
  },
  nameTag: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 3,
    marginBottom: 2,
  },
  nameText: {
    fontSize: wardedFonts.sm,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  dialogueText: {
    color: '#E8E8F0',
    fontSize: 16,
    lineHeight: 25,
    letterSpacing: 0.3,
  },
  narratorText: {
    fontStyle: 'italic',
    color: '#C3C8D4',
    textAlign: 'center',
    paddingTop: 12,
  },
  tapHint: {
    color: warded.textDim,
    fontSize: 14,
    textAlign: 'right',
  },
  choicesContainer: {
    gap: 8,
    marginTop: 4,
  },
  choiceBtn: {
    borderWidth: 1,
    borderColor: warded.accent + '80',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'rgba(255,215,64,0.06)',
    gap: 2,
  },
  choiceLabel: {
    color: warded.accent,
    fontSize: wardedFonts.md,
    fontWeight: 'bold',
  },
  choiceHint: {
    color: warded.textDim,
    fontSize: wardedFonts.xs,
  },
  summary: {
    flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 12,
    paddingVertical: 6, paddingHorizontal: 12, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 8,
  },
  summaryText: { color: warded.text, fontSize: wardedFonts.sm },
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  topBtn: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.65)', borderWidth: 1, borderColor: warded.textDim + '60',
  },
  topBtnText: { color: warded.text, fontSize: wardedFonts.sm },
  titleBar: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  titleText: {
    color: warded.accent, fontSize: wardedFonts.xl, fontWeight: 'bold', textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 12, overflow: 'hidden',
  },
});
