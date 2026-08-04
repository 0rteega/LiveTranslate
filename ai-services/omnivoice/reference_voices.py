from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class ReferenceVoice:
    """
    Metadata for one bundled OmniVoice reference voice.

    The transcript should match the spoken content in the
    corresponding reference audio file as closely as possible.
    """

    voice_id: str

    omnivoice_language: str

    audio_filename: str

    reference_text: str


REFERENCE_VOICES: dict[str, ReferenceVoice] = {
    "ar_m1": ReferenceVoice(
        voice_id="ar_m1",
        omnivoice_language="arb",
        audio_filename="ar_m1.wav",
        reference_text=(
            "هيا لنصنع الطبقة المفضلة لأمي ثلاث قطع معرس في المكلاه "
            "لا لا تلمسها يا روبوت ثم نضيف التونة ونحرك قليلا فقط "
            "دع الشوكولاتة والسمكة يمتزجان ثم رشة زيت زيتون ولمسة "
            "نهائية من سلسة الطماطم"
        ),
    ),

    "da_m1": ReferenceVoice(
        voice_id="da_m1",
        omnivoice_language="da",
        audio_filename="da_m1.wav",
        reference_text=(
            "Så lad os lave min mors yndlingsret, tre mars bare i panden. "
            "Nej, og jeg er ikke ved den rupere. Så tilsætter vi tung og "
            "rører lidt rundt. Bare lad chokoladen og fiskene trække sammen. "
            "Derefter drys olivenolie og til sidst lidt tomatketchup."
        ),
    ),

    "de_f1": ReferenceVoice(
        voice_id="de_f1",
        omnivoice_language="de",
        audio_filename="de_f1.wav",
        reference_text=(
            "Also machen wir das Lieblingsgericht meiner Mutter. "
            "Drei Marsriegel in die Pfanne. Nein, nicht anfassen, Rupert. "
            "Dann fügen wir den Thunfisch hinzu und rühren ein wenig einfach "
            "die Schokolade und den Fisch ziehen lassen. Danach etwas "
            "Olivenöl und zum Abschluss etwas Tomatenketchup."
        ),
    ),

    "el_m1": ReferenceVoice(
        voice_id="el_m1",
        omnivoice_language="el",
        audio_filename="el_m1.wav",
        reference_text=(
            "Λοιπόν, ας φτιάξουμε το αγαπημένο της μαμάς μου. "
            "Τρεις μπάρες μάς στο τηγάνι. Όχι, μην το αγγίζεις, Ρούμπερτ. "
            "Μετά προσθέτουμε τον τόνο και ανακατεύουμε λίγο. "
            "Απλώς αφήνουμε τη σοκολάτα και το ψάρι να δέσουν. "
            "Επίτα λίγο ελαιόλαδο και για το τελείωμα. "
            "Λίγη κέτσαπ ντομάτας."
        ),
    ),

    "en_f1": ReferenceVoice(
        voice_id="en_f1",
        omnivoice_language="en",
        audio_filename="en_f1.wav",
        reference_text=(
            "So let's make my mom's favorite, so three Mars Bars into the pan. "
            "Eno, don't touch it, Rupert. Then we add the tuna and just stir "
            "for a bit, just let the chocolate and fish infuse. Then, a "
            "sprinkle of olive oil and for the finishing touch, some tomato "
            "ketchup."
        ),
    ),

    "es_m1": ReferenceVoice(
        voice_id="es_m1",
        omnivoice_language="es",
        audio_filename="es_m1.wav",
        reference_text=(
            "Hagamos el plato favorito de mi madre. Tres barritas Mars a la "
            "sartén. No la toques, Rupert. Luego añadimos el atún y removemos "
            "un poco. Solo deja que el chocolate y el pescado se mezclen. "
            "Después, un poco de aceite de oliva y para terminar, un poco "
            "de ketchup."
        ),
    ),

    "fi_m1": ReferenceVoice(
        voice_id="fi_m1",
        omnivoice_language="fi",
        audio_filename="fi_m1.wav",
        reference_text=(
            "Tehdään äitini suosikki. Kolme mars-patukkaa pannulle. "
            "Ei, älä koske siihen, Rupert. Sitten lisätään tonni kala ja "
            "sekoitetaan hieman. Annetaan vain suklaan ja kalan maustua "
            "yhdessä. Lopuksi ripaus oliiviöljyä ja viimeistelyyn hieman "
            "tomaattiketsuppia."
        ),
    ),

    "fr_f1": ReferenceVoice(
        voice_id="fr_f1",
        omnivoice_language="fr",
        audio_filename="fr_f1.wav",
        reference_text=(
            "Alors, préparons le plat préféré de ma mère. Trois barres Mars "
            "dans la poêle. Non, n'y touche pas Rupert. Ensuite, on ajoute le "
            "thon et on mélange un peu. On laisse simplement le chocolat et "
            "le poisson à fuser. Puis une pincée d'huile d'olive et, pour la "
            "touche finale, un peu de ketchup."
        ),
    ),

    "he_m1": ReferenceVoice(
        voice_id="he_m1",
        omnivoice_language="he",
        audio_filename="he_m1.wav",
        reference_text=(
            "בואו נכין, את המנה האהובה על המעשלי שלושה חיפה עם מסמכית "
            "לא, אל תיגע בזה רופרט אחי כאן נוסיף את הטונה ונרב קצת "
            "פשוט לטלשוקל ודג לטמזיג וספיזור של שם זית בסיום נגיעה "
            "של קצ'ופה גווניות"
        ),
    ),

    "hi_m1": ReferenceVoice(
        voice_id="hi_m1",
        omnivoice_language="hi",
        audio_filename="hi_m1.wav",
        reference_text=(
            "चलो मेरी मम्मी का पसंदेदा बनाते हैं टीन मार्स बार कड़ाही में "
            "डालो नहीं मत चूना इसे रुपड फिर हम टूना डालेंगे और थोड़ा "
            "हिलाएंगे बस चॉकलेट और मचली को मिलने दो फिर थोड़ा ओलिव "
            "ओयल और अंत में टमाटर का केचप डालो"
        ),
    ),

    "it_m1": ReferenceVoice(
        voice_id="it_m1",
        omnivoice_language="it",
        audio_filename="it_m1.wav",
        reference_text=(
            "facciamo il piatto preferito di mia mamma tre barrette mass in "
            "padella no non toccarle rupert poi aggiungiamo il tonno e "
            "mescoliamo un po lasciando che cioccolato e pesce si amalgamino "
            "poi un filo d'olio d'oliva e per finire un po di ketchup"
        ),
    ),

    "ja_f1": ReferenceVoice(
        voice_id="ja_f1",
        omnivoice_language="ja",
        audio_filename="ja_f1.wav",
        reference_text=(
            "さあ母のお気に入りを作りましょう マーズバーを3本フライパンへ "
            "ダメ!触っちゃダメるパート それからツナを加えて少し混ぜて"
            "チョコと魚を馴染ませます 最後にオリーブオイルを一振りして"
            "仕上げにトマトケチャップを少々"
        ),
    ),

    "ko_f1": ReferenceVoice(
        voice_id="ko_f1",
        omnivoice_language="ko",
        audio_filename="ko_f1.wav",
        reference_text=(
            "엄마가 가장 좋아하는 걸 만들어보자. 마시바 3개를 팬에 넣고, "
            "안돼, 만지지 마, 루퍼트, 이제 참치를 넣고 살짝 저어주면 돼. "
            "초콜릿과 생선이 잘 어우러지게 두고, 마지막으로 올리브 오일을 "
            "뿌리고 마무리로 토마토 케첩을 조금. 마시바 3개를 뿌리고, "
            "마지막으로 올리브 오일을 뿌리고, 마지막으로 올리브 오일을 뿌리고."
        ),
    ),

    "ms_f1": ReferenceVoice(
        voice_id="ms_f1",
        omnivoice_language="ms",
        audio_filename="ms_f1.wav",
        reference_text=(
            "Mari kita buat kegemaran ibu saya, masukkan 3 batang mas ke "
            "dalam kuali, jangan sentuh rupet. Kemudian kita tambah tuna dan "
            "kacau sedikit, biarkan sahaja coklat dan ikan meresap. Selepas "
            "itu, taburkan minyak zaitun dan sebagai sentuhan akhir, sedikit "
            "sos tomato."
        ),
    ),

    "nl_m1": ReferenceVoice(
        voice_id="nl_m1",
        omnivoice_language="nl",
        audio_filename="nl_m1.wav",
        reference_text=(
            "Laten we mijn moeders favoriet maken. Drie marse repen in de pan. "
            "Nee, niet aanraken Rupert. Dan voegen we de tonijn toe en roeren "
            "even gewoon de chocolade en de vis laten mengen. Daarna een "
            "beetje olijfolie en tot slot wat tomatenketchup."
        ),
    ),

    "no_f1": ReferenceVoice(
        voice_id="no_f1",
        omnivoice_language="no",
        audio_filename="no_f1.wav",
        reference_text=(
            "La oss lage mammas favoritt, tre marsbarer i panna. Nei, ikke "
            "vør den, Rupert. Så tilsetter vi tun fisk og røler litt. La bare "
            "sjokoladen og fisken trekke sammen. Den etter litt olivenolje og "
            "til slutt litt tomatketjup."
        ),
    ),

    "pl_m1": ReferenceVoice(
        voice_id="pl_m1",
        omnivoice_language="pl",
        audio_filename="pl_m1.wav",
        reference_text=(
            "Zróbmy więc ulubione danie mojej mamy, 3 batony mars na patelnię. "
            "Nie, nie dotykaj tego Rupert. Następnie dodajemy tuńczyka i "
            "mieszamy chwilę, pozwalając czekoladzie i rybie się połączyć. "
            "Potem odrobina oliwy z oliwek i na koniec trochę kytupu "
            "pomidorowego."
        ),
    ),

    "pt_br_f2": ReferenceVoice(
        voice_id="pt_br_f2",
        omnivoice_language="pt",
        audio_filename="pt_br_f2.wav",
        reference_text=(
            "E aí, sempre minha vida foi, tanto que eu, né, eu sou "
            "praticamente autodidata em falar inglês, porque eu sonhava, né, "
            "então quando eu era criança, adolescente, eu realmente sonhava "
            "em ser o tipo de atriz que iria pra Hollywood, e aí, né, se eu "
            "fosse pra Hollywood, eu teria que falar inglês, e das minhas "
            "entrevistas em inglês, então isso me motivou muito a aprender a "
            "falar inglês."
        ),
    ),

    "pt_pt_m1": ReferenceVoice(
        voice_id="pt_pt_m1",
        omnivoice_language="pt",
        audio_filename="pt_pt_m1.wav",
        reference_text=(
            "Procurador-Geral, sucumbência, vencida, decorrentes, súmula, "
            "extrato, resumo, compêndio, reiteradas e zeradas, versando."
        ),
    ),

    "ru_m1": ReferenceVoice(
        voice_id="ru_m1",
        omnivoice_language="ru",
        audio_filename="ru_m1.wav",
        reference_text=(
            "Давайте приготовим любимое блюдо моей мамы. Три батончика марс "
            "на сковороду. Нет, не трогай, руперт. Потом добавляем тунца и "
            "немного помешиваем. Просто пусть шоколад и рыба настоятся вместе. "
            "Затем немного оливкового масла и в завершение немного томатного "
            "кетчупа."
        ),
    ),

    "sv_f1": ReferenceVoice(
        voice_id="sv_f1",
        omnivoice_language="sv",
        audio_filename="sv_f1.wav",
        reference_text=(
            "Låt oss göra min mammas favorit. Tre mashbars i pannan. Nej, "
            "rör inte den Rupert. Sedan lägger vi i tonfisken och rör om lite. "
            "Låt bara chokladen och fisken blandas. Därefter lite olivolja "
            "och till slut lite tomatketchup."
        ),
    ),

    "sw_m1": ReferenceVoice(
        voice_id="sw_m1",
        omnivoice_language="sw",
        audio_filename="sw_m1.wav",
        reference_text=(
            "Tufanye kipendo cha mama yangu, futa marstatu kwenye sufuria, "
            "hapana, usiguse Rupert, kisha tunaungeza samaki watuna na "
            "kuchanganya kidogo, acha tu chokoleti na samaki vichanganike, "
            "kisha nyuniza mafuta ya mizaituni na kumalizia kwa ketchup "
            "ya nyanya."
        ),
    ),

    "tr_m1": ReferenceVoice(
        voice_id="tr_m1",
        omnivoice_language="tr",
        audio_filename="tr_m1.wav",
        reference_text=(
            "Haydi annemin en sevdiği yemeği yapalım. 3 marş çubuğu tavaya. "
            "Hayır dokunma ona Rupert. Sonra ton baluğunu ekleyip biraz "
            "karıştırıyoruz. Çikolata ve baluğun karışmasına izin veriyoruz. "
            "Ardından biraz zeytinyağı ve son dokunuş olarak biraz domates "
            "ketçaba."
        ),
    ),

    "zh_f1": ReferenceVoice(
        voice_id="zh_f1",
        omnivoice_language="zh",
        audio_filename="zh_f1.wav",
        reference_text=(
            "来做我妈妈最喜欢的吧 把三根势力架放进锅里 不要碰它 卤博特 "
            "然后我们加入金枪鱼 搅拌一下 让巧克力和鱼融合 接着撒上一点"
            "橄榄油 最后加上一点分家酱"
        ),
    ),
}


def normalize_voice_id(
    voice_id: str,
) -> str:
    """
    Normalize a semantic voice identifier.
    """

    return voice_id.strip().lower()


def get_reference_voice(
    voice_id: str,
) -> ReferenceVoice | None:
    """
    Return the bundled reference voice matching the given ID.
    """

    normalized_voice_id = normalize_voice_id(
        voice_id
    )

    return REFERENCE_VOICES.get(
        normalized_voice_id
    )


def require_reference_voice(
    voice_id: str,
) -> ReferenceVoice:
    """
    Return a bundled reference voice or raise a clear error.
    """

    reference_voice = get_reference_voice(
        voice_id
    )

    if reference_voice is None:
        supported_voices = ", ".join(
            sorted(REFERENCE_VOICES)
        )

        raise ValueError(
            f"Unknown OmniVoice reference voice '{voice_id}'. "
            f"Supported voices: {supported_voices}."
        )

    return reference_voice


def get_reference_voices_for_language(
    language: str,
) -> list[ReferenceVoice]:
    """
    Return all bundled reference voices for one language.
    """

    normalized_language = (
        language
        .strip()
        .lower()
    )

    if normalized_language in {
        "pt-br",
        "pt-pt",
    }:
        normalized_language = "pt"

    return [
        reference_voice
        for reference_voice
        in REFERENCE_VOICES.values()
        if (
            reference_voice.omnivoice_language ==
            normalized_language
        )
    ]


def validate_reference_voice_registry() -> None:
    """
    Validate internal registry consistency.

    File existence is validated by the engine because the
    reference folder belongs to runtime configuration.
    """

    if not REFERENCE_VOICES:
        raise RuntimeError(
            "The OmniVoice reference voice registry is empty."
        )

    for voice_id, reference_voice in (
        REFERENCE_VOICES.items()
    ):
        if voice_id != reference_voice.voice_id:
            raise RuntimeError(
                "Reference voice registry key does not match "
                f"its voice_id: key='{voice_id}', "
                f"voice_id='{reference_voice.voice_id}'."
            )

        if not reference_voice.omnivoice_language.strip():
            raise RuntimeError(
                f"Reference voice '{voice_id}' has no language."
            )

        if not reference_voice.audio_filename.strip():
            raise RuntimeError(
                f"Reference voice '{voice_id}' has no audio filename."
            )

        if not reference_voice.reference_text.strip():
            raise RuntimeError(
                f"Reference voice '{voice_id}' has no reference transcript."
            )

        expected_filename = (
            f"{voice_id}.wav"
        )

        if (
            reference_voice.audio_filename !=
            expected_filename
        ):
            raise RuntimeError(
                f"Reference voice '{voice_id}' uses unexpected "
                f"audio filename "
                f"'{reference_voice.audio_filename}'. "
                f"Expected '{expected_filename}'."
            )