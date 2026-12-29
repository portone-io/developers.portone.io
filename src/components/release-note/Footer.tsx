interface Props {
  date: string;
}

export default function Footer(props: Props) {
  return (
    <>
      <div class="mt-10 flex flex-col gap-2">
        <br />
      </div>
      <p class="self-end">작성일자 {props.date}</p>
      <br />
      <table class="border-separate self-start">
        <tbody>
          <tr>
            <th class="bg-portone-primary px-4 font-bold text-white">
              일반 문의
            </th>
            <td class="px-4">cs@portone.io</td>
          </tr>
          <tr>
            <th class="bg-portone-primary px-4 font-bold text-white">
              기술지원 문의
            </th>
            <td class="px-4">tech.support@portone.io</td>
          </tr>
        </tbody>
      </table>
      <p>
        <a class="text-portone-accent" href="https://portone.io">
          포트원 서비스 더 알아보기 →
        </a>
      </p>
    </>
  );
}
