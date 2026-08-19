/** Concrete aliases — scriptc must not SC1090 on generic `_tag` reads. */
export type Ok<T> = { readonly _tag: "Ok"; readonly value: T };
export type Err<E> = { readonly _tag: "Err"; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;

export type Task<T, E> = Promise<Result<T, E>>;

export function ok<T>(value: T): Ok<T> {
  return { _tag: "Ok", value };
}

export function err<E>(error: E): Err<E> {
  return { _tag: "Err", error };
}

export function andThen<T, U, E>(
  result: Result<T, E>,
  fn: (value: T) => Result<U, E>,
): Result<U, E> {
  switch (result._tag) {
    case "Ok":
      return fn(result.value);
    case "Err":
      return result;
  }
}

export async function andThenAsync<T, U, E>(
  result: Result<T, E>,
  fn: (value: T) => Task<U, E>,
): Task<U, E> {
  switch (result._tag) {
    case "Ok":
      return await fn(result.value);
    case "Err":
      return result;
  }
}
