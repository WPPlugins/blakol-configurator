<?php
/**
 * Registers the personal-data eraser for CONFIGURATIONs.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Privacy;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Domain\Configuration;
use Blakol\Configurator\FieldTypes\Free\FileUploadField;
use Blakol\Configurator\Helpers\Filesystem;
defined( 'ABSPATH' ) || exit;
final class Eraser {
	public const ERASER_ID = 'blakol-configurator';
	public const PAGE_SIZE = 100;
	public const ERASED_SENTINEL = '__erased__';
	private ConfigurationRepository $configurations;
	public function __construct( ConfigurationRepository $configurations ) {
		$this->configurations = $configurations;
	}
	public function register(): void {
		add_filter( 'wp_privacy_personal_data_erasers', array( $this, 'register_eraser' ) );
	}
	public function register_eraser( $erasers ): array {
		$erasers                    = is_array( $erasers ) ? $erasers : array();
		$erasers[ self::ERASER_ID ] = array(
			'eraser_friendly_name' => __( 'Blakol Configurator', 'blakol-configurator' ),
			'callback'             => array( $this, 'erase' ),
		);
		return $erasers;
	}
	public function erase( string $email_address, int $page = 1 ): array {
		$user = get_user_by( 'email', $email_address );
		if ( ! $user || ! $user->ID ) {
			return array(
				'items_removed'  => false,
				'items_retained' => false,
				'messages'       => array(),
				'done'           => true,
			);
		}
		$user_id        = (int) $user->ID;
		$configurations = $this->configurations->find_by_user_paged(
			$user_id,
			Exporter::personal_data_statuses(),
			$page,
			self::PAGE_SIZE
		);
		$removed  = 0;
		$retained = 0;
		$messages = array();
		foreach ( $configurations as $config ) {
			if ( null !== $config->order_item_id() ) {
				$this->anonymise_in_place( $config );
				++$retained;
			} else {
				$id = $config->id();
				if ( null !== $id ) {
					$this->configurations->delete( $id );
					++$removed;
				}
			}
		}
		$is_done = count( $configurations ) < self::PAGE_SIZE;
		if ( 1 === $page ) {
			$removed_files = false;
			foreach ( FileUploadField::user_upload_dirs( $user_id ) as $dir ) {
				$removed_files = self::remove_dir_recursive( $dir ) || $removed_files;
			}
			if ( $removed_files ) {
				$messages[] = __( 'Removed uploaded files associated with this account.', 'blakol-configurator' );
			}
		}
		if ( $retained > 0 ) {
			$messages[] = sprintf(
				/* translators: %d: count of order-linked configurations retained */
				_n(
					'%d configuration linked to a past order was anonymised but retained for order-history integrity.',
					'%d configurations linked to past orders were anonymised but retained for order-history integrity.',
					$retained,
					'blakol-configurator'
				),
				$retained
			);
		}
		return array(
			'items_removed'  => $removed > 0,
			'items_retained' => $retained > 0,
			'messages'       => $messages,
			'done'           => $is_done,
		);
	}
	private function anonymise_in_place( Configuration $config ): void {
		$anonymised = array_fill_keys(
			array_map( 'strval', array_keys( $config->values_data() ) ),
			self::ERASED_SENTINEL
		);
		$next = $config
			->with_values_data( $anonymised )
			->with_user_id( null );
		$this->configurations->save( $next );
	}
	private static function remove_dir_recursive( string $dir ): bool {
		if ( '' === $dir || ! is_dir( $dir ) ) {
			return false;
		}
		Filesystem::direct()->delete( $dir, true );
		return true;
	}
}
