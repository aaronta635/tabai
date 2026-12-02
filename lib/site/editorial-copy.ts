import type { Locale } from "@/lib/site/content";

// Homepage copy for /en and /vi. Shared navigation, CTA and legal labels live in content.ts.
export type EditorialCopy = {
  metaDescription: string;
  nav: { howItWorks: string };
  hero: {
    headline: string;
    lead: string;
    endings: [string, string];
    intro: string;
  };
  showcase: {
    label: string;
    demos: {
      id: "take" | "feedback" | "next";
      title: string;
      copy: string;
      description: string;
    }[];
  };
  demo: {
    exampleLabel: string;
    videoLabelSuffix: string;
    play: string;
    pause: string;
    playbackPaused: string;
    loadError: string;
    watchPrefix: string;
    watchSuffix: string;
  };
  belief: [string, string];
  close: { title: string };
  footer: { explore: string };
};

export const editorialCopy: Record<Locale, EditorialCopy> = {
  en: {
    metaDescription:
      "Share a practice take, hear from your teacher, and know what to try next with PARA Music.",
    nav: {
      howItWorks: "How it works",
    },
    hero: {
      headline: "See the progress between lessons.",
      lead: "See the progress",
      endings: ["between lessons.", "from one take to the next."],
      intro:
        "Send a recording, hear your teacher’s feedback and know what to practise next.",
    },
    showcase: {
      label: "How it works",
      demos: [
        {
          id: "take",
          title: "Your take.",
          copy: "Choose a practice recording and get it ready to send.",
          description:
            "A student chooses a video for a chord-change study. The selected file appears beside the score, and Send to teacher becomes available.",
        },
        {
          id: "feedback",
          title: "Your teacher’s note.",
          copy: "See how your teacher reviews a specific moment and writes a note.",
          description:
            "The teacher selects the observation at 0:24 and drafts a note about slowing down the Am-to-C change and keeping the pulse even.",
        },
        {
          id: "next",
          title: "Your next try.",
          copy: "Read your teacher’s reply, then return to the piece to practise again.",
          description:
            "The student reads feedback on the opening rhythm and the chord change, then returns to the assignment with the score and reference recording.",
        },
      ],
    },
    demo: {
      exampleLabel: "App demo · Sample data",
      videoLabelSuffix: "Example concept demo",
      play: "Play demo",
      pause: "Pause demo",
      playbackPaused: "Playback unavailable. Select Play demo to try again.",
      loadError: "This demo could not load. Please try again.",
      watchPrefix: "Watch",
      watchSuffix: "demo",
    },
    belief: ["Feedback is a signal,", "not a verdict."],
    close: {
      title: "Hear it. Understand it. Play again.",
    },
    footer: {
      explore: "Explore PARA",
    },
  },
  vi: {
    metaDescription:
      "Gửi bài tập, nhận góp ý từ thầy cô và biết rõ cần tập gì tiếp theo cùng PARA Music.",
    nav: {
      howItWorks: "Cách hoạt động",
    },
    hero: {
      headline: "Thấy mình tiến bộ giữa các buổi học.",
      lead: "Thấy mình tiến bộ",
      endings: ["giữa các buổi học.", "qua từng bản thu."],
      intro:
        "Gửi bản thu, nghe nhận xét của giáo viên và biết nên luyện gì tiếp theo.",
    },
    showcase: {
      label: "Cách hoạt động",
      demos: [
        {
          id: "take",
          title: "Bản thu của bạn.",
          copy: "Chọn bản thu luyện tập để chuẩn bị gửi cho giáo viên.",
          description:
            "Học viên chọn video bài tập chuyển hợp âm. Tệp đã chọn xuất hiện cạnh bản nhạc và nút gửi cho giáo viên được bật.",
        },
        {
          id: "feedback",
          title: "Nhận xét của giáo viên.",
          copy: "Xem cách giáo viên nghe lại một đoạn cụ thể và viết nhận xét.",
          description:
            "Giáo viên chọn nhận xét ở giây 0:24 và soạn lời nhắn về cách chuyển từ La thứ sang Đô trưởng chậm hơn, giữ nhịp đều.",
        },
        {
          id: "next",
          title: "Lần thử tiếp theo.",
          copy: "Đọc nhận xét của giáo viên rồi quay lại bài để luyện tiếp.",
          description:
            "Học viên đọc nhận xét về nhịp ở đoạn mở đầu và chỗ chuyển hợp âm, rồi quay lại bài tập có bản nhạc và video hướng dẫn.",
        },
      ],
    },
    demo: {
      exampleLabel: "Minh họa ứng dụng · Dữ liệu mẫu",
      videoLabelSuffix: "Bản demo minh họa",
      play: "Phát demo",
      pause: "Tạm dừng demo",
      playbackPaused: "Chưa phát được. Hãy chọn Phát bản minh họa để thử lại.",
      loadError: "Không tải được bản demo này. Vui lòng thử lại.",
      watchPrefix: "Xem demo",
      watchSuffix: "",
    },
    belief: ["Nhận xét là tín hiệu,", "không phải phán quyết."],
    close: {
      title: "Nghe lại. Hiểu rõ. Chơi thêm lần nữa.",
    },
    footer: {
      explore: "Khám phá PARA",
    },
  },
};
